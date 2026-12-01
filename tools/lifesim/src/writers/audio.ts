import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/**
 * Speak a transcript into an .m4a voice note using macOS text-to-speech
 * (`say` + `afconvert`, both built in). Returns the clip length in seconds,
 * or null where text-to-speech is unavailable.
 */
export async function synthesizeVoiceNote(transcript: string, outPath: string, voice = "Rishi"): Promise<number | null> {
  const dir = await mkdtemp(join(tmpdir(), "lifesim-"));
  const aiff = join(dir, "note.aiff");
  try {
    try {
      await run("say", ["-v", voice, "-o", aiff, transcript]);
    } catch {
      await run("say", ["-o", aiff, transcript]); // voice not installed: use the system default
    }
    await run("afconvert", ["-f", "m4af", "-d", "aac", aiff, outPath]);
    const { stdout } = await run("afinfo", [outPath]);
    const match = /estimated duration: ([\d.]+)/.exec(stdout);
    return match ? Number(match[1]) : 0;
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
