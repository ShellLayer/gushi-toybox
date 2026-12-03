"""Generate the explicitly labelled auxiliary readings used in the textbook library."""
import asyncio
import json
import subprocess

import edge_tts
from generate_tts import ROOT_DIR, synthesize_one


async def main():
    # Let Vite read the exact TypeScript curriculum and derive the same filenames as the browser.
    script = """
        import { createServer } from 'vite';
        const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
        try {
          const { LIBRARY, auxiliaryReading } = await server.ssrLoadModule('/src/data/library.ts');
          console.log(JSON.stringify(LIBRARY.map(auxiliaryReading).filter(Boolean)));
        } finally { await server.close(); }
    """
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT_DIR,
                            capture_output=True, encoding="utf-8", check=True)
    entries = json.loads(result.stdout.strip().splitlines()[-1])
    output = ROOT_DIR / "public" / "reading-practice"
    output.mkdir(parents=True, exist_ok=True)
    slots = asyncio.Semaphore(3)
    results = await asyncio.gather(*(synthesize_one(slots, edge_tts, entry["file"], entry["text"],
                                                  output / entry["file"], False, [], {}) for entry in entries))
    for name, ok, details in results:
        print(name, "OK" if ok else "FAILED", details)
    return int(any(not ok for _, ok, _ in results))


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
