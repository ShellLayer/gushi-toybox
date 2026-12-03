"""Batch generate warm Chinese child-friendly TTS MP3 assets using edge-tts.

Reads keys and Chinese scripts from src/data/voiceManifest.ts so there is a single source of truth.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import subprocess
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_DIR = ROOT_DIR / "public" / "audio"

VOICE_NAME = "zh-CN-XiaoyiNeural"
VOICE_RATE = "-10%"
VOICE_PITCH = "+4Hz"


CUE_PATH = ROOT_DIR / "src" / "data" / "voiceCues.json"


def read_scripts():
    # Read the game's actual prompts, including choices derived from the question data.
    script = """
        import { createServer } from 'vite';
        const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
        try {
            const { VOICE_MANIFEST } = await server.ssrLoadModule('/src/data/voiceManifest.ts');
            const { POEM_LIST } = await server.ssrLoadModule('/src/data/poems.ts');
            const verses = {};
            for (const poem of POEM_LIST) {
                verses[poem.fullVoiceKey] = poem.lines.flatMap(line => line.verses.map(v => v.text));
                for (const line of poem.lines) {
                    if (line.verses.length > 1) verses[line.voiceKey] = line.verses.map(v => v.text);
                }
            }
            console.log(JSON.stringify([VOICE_MANIFEST, verses]));
        } finally { await server.close(); }
    """
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT_DIR,
                            capture_output=True, encoding="utf-8", check=True)
    return json.loads(result.stdout.strip().splitlines()[-1])


async def synthesize_one(
    semaphore: asyncio.Semaphore,
    edge_tts_mod: object,
    key: str,
    text: str,
    out_path: Path,
    refresh: bool,
    verses: list[str],
    cues: dict[str, list[float]],
) -> tuple[str, bool, str]:
    if not refresh and (not verses or key in cues) and out_path.exists() and out_path.stat().st_size > 1024:
        return key, True, f"cached ({out_path.stat().st_size} bytes)"

    async with semaphore:
        last_err = "unknown error"
        for attempt in range(3):
            with NamedTemporaryFile(dir=out_path.parent, suffix=".mp3.tmp", delete=False) as tmp:
                tmp_path = Path(tmp.name)
            try:
                communicate = edge_tts_mod.Communicate(
                    text=text,
                    voice=VOICE_NAME,
                    rate=VOICE_RATE,
                    pitch=VOICE_PITCH,
                    boundary="WordBoundary" if verses else "SentenceBoundary",
                )
                if verses:
                    boundaries = []
                    with tmp_path.open("wb") as audio:
                        async for chunk in communicate.stream():
                            if chunk["type"] == "audio":
                                audio.write(chunk["data"])
                            elif chunk["type"] == "WordBoundary":
                                boundaries.append((chunk["text"], chunk["offset"] / 10_000_000))
                    # Locate each verse in the words from this exact take, after any title and author.
                    clean = lambda value: "".join(re.findall(r"[\u3400-\u9fff]", value))
                    spoken = "".join(clean(word) for word, _ in boundaries)
                    timestamps = [offset for word, offset in boundaries for _ in clean(word)]
                    body = "".join(clean(verse) for verse in verses)
                    if not spoken.endswith(body):
                        raise ValueError(f"Word boundaries disagree with poem: {spoken}")
                    cursor = len(spoken) - len(body)
                    starts = []
                    for verse in verses:
                        starts.append(round(timestamps[cursor], 3))
                        cursor += len(clean(verse))
                    if any(b <= a for a, b in zip(starts, starts[1:])):
                        raise ValueError(f"Indistinct verse boundaries: {starts}")
                else:
                    await communicate.save(str(tmp_path))
                if tmp_path.exists() and tmp_path.stat().st_size > 1024:
                    tmp_path.replace(out_path)
                    if verses:
                        cues[key] = starts
                    return key, True, f"{out_path.stat().st_size} bytes"
                last_err = "empty output"
            except Exception as exc:  # pragma: no cover - network dependent
                last_err = str(exc)
            finally:
                tmp_path.unlink(missing_ok=True)
            await asyncio.sleep(0.6 * (attempt + 1))
        return key, False, last_err


async def main_async() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", metavar="KEY", nargs="+", default=[],
                        help="regenerate named clips after changing their narration")
    args = parser.parse_args()
    try:
        import edge_tts  # type: ignore
    except ImportError:
        print(
            "[generate_tts] edge-tts is not installed. Run `python -m pip install edge-tts` first.\n"
            "Frontend will seamlessly fall back to browser Web Speech Synthesis.",
            file=sys.stderr,
        )
        return 1

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    entries, verse_scripts = read_scripts()
    cues = json.loads(CUE_PATH.read_text(encoding="utf-8")) if CUE_PATH.exists() else {}
    refresh_keys = set(args.refresh)
    unknown_keys = refresh_keys.difference(entries)
    if unknown_keys:
        parser.error(f"Unknown voice keys: {', '.join(sorted(unknown_keys))}")
    print(f"[generate_tts] Found {len(entries)} entries in VOICE_MANIFEST.")

    semaphore = asyncio.Semaphore(2)
    tasks = [
        synthesize_one(semaphore, edge_tts, key, text, OUTPUT_DIR / f"{key}.mp3", key in refresh_keys,
                       verse_scripts.get(key, []), cues)
        for key, text in entries.items()
    ]

    results = await asyncio.gather(*tasks)
    CUE_PATH.write_text(json.dumps(cues, ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf-8")
    ok_count = sum(1 for _, ok, _ in results if ok)
    fail_items = [(k, msg) for k, ok, msg in results if not ok]

    for key, ok, info in results:
        status = "OK" if ok else "FAIL"
        print(f"  [{status}] {key}.mp3 ({info})")

    print(f"[generate_tts] Completed: {ok_count}/{len(results)} succeeded.")
    if fail_items:
        print(
            "[generate_tts] Some audio files failed (network may be offline). "
            "Browser speechSynthesis fallback remains active.",
            file=sys.stderr,
        )
    return 1 if fail_items else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main_async()))
