"""Batch generate warm Chinese child-friendly TTS MP3 assets using edge-tts.

Reads keys and Chinese scripts from src/data/voiceManifest.ts so there is a single source of truth.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import subprocess
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_DIR = ROOT_DIR / "public" / "audio"

VOICE_NAME = "zh-CN-XiaoyiNeural"
VOICE_RATE = "-10%"
VOICE_PITCH = "+4Hz"


def read_manifest() -> dict[str, str]:
    # Read the game's actual prompts, including choices derived from the question data.
    script = """
        import { createServer } from 'vite';
        const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
        try {
            const { VOICE_MANIFEST } = await server.ssrLoadModule('/src/data/voiceManifest.ts');
            console.log(JSON.stringify(VOICE_MANIFEST));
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
) -> tuple[str, bool, str]:
    if not refresh and out_path.exists() and out_path.stat().st_size > 1024:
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
                )
                await communicate.save(str(tmp_path))
                if tmp_path.exists() and tmp_path.stat().st_size > 1024:
                    tmp_path.replace(out_path)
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
    entries = read_manifest()
    refresh_keys = set(args.refresh)
    unknown_keys = refresh_keys.difference(entries)
    if unknown_keys:
        parser.error(f"Unknown voice keys: {', '.join(sorted(unknown_keys))}")
    print(f"[generate_tts] Found {len(entries)} entries in VOICE_MANIFEST.")

    semaphore = asyncio.Semaphore(2)
    tasks = [
        synthesize_one(semaphore, edge_tts, key, text, OUTPUT_DIR / f"{key}.mp3", key in refresh_keys)
        for key, text in entries.items()
    ]

    results = await asyncio.gather(*tasks)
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
