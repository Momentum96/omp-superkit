import { createHash } from "node:crypto";
import { chmodSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const upstream = "can1357/oh-my-pi";

async function download(url: string, timeout: number): Promise<Response> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error(`Unable to download ${url}: HTTP ${response.status}`);
  return response;
}

export async function withLatestStockOmp(run: (binary: string, version: string) => Promise<void>): Promise<void> {
  const { platform, arch } = process;
  if ((platform !== "darwin" && platform !== "linux") || (arch !== "arm64" && arch !== "x64")) {
    throw new Error(`No supported stock OMP test binary for ${platform}/${arch}`);
  }

  // Resolve the stable release each time; an installed or previously pinned binary cannot take precedence.
  const release: unknown = await (await download(`https://api.github.com/repos/${upstream}/releases/latest`, 15_000)).json();
  if (typeof release !== "object" || release === null || !("tag_name" in release) ||
    typeof release.tag_name !== "string" || !/^v\d+\.\d+\.\d+$/.test(release.tag_name)) {
    throw new Error("The official latest OMP release did not advertise a stable version tag");
  }
  const base = `https://github.com/${upstream}/releases/download/${release.tag_name}`;
  const asset = `omp-${platform}-${arch}`;
  const checksums = await (await download(`${base}/SHA256SUMS.txt`, 15_000)).text();
  const hashes = checksums.split(/\r?\n/).flatMap(line => {
    const match = /^([a-f\d]{64})[ \t]+\*?(\S+)$/i.exec(line.trim());
    return match?.[2] === asset ? [match[1].toLowerCase()] : [];
  });
  if (hashes.length !== 1) throw new Error(`Expected one published SHA-256 for ${asset} at ${release.tag_name}`);

  const directory = mkdtempSync(join(tmpdir(), "omp-stock-host-"));
  const binary = join(directory, "omp");
  try {
    await Bun.write(binary, await download(`${base}/${asset}`, 180_000));
    const hash = createHash("sha256");
    for await (const chunk of Bun.file(binary).stream()) hash.update(chunk);
    if (hash.digest("hex") !== hashes[0]) throw new Error(`SHA-256 mismatch for ${asset} at ${release.tag_name}`);
    chmodSync(binary, 0o700);
    console.log(`Using verified stock OMP ${release.tag_name}`);
    await run(binary, release.tag_name.slice(1));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
