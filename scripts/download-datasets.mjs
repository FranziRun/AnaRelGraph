import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";

const datasets = [
  {
    name: "soc-Epinions1",
    url: "https://snap.stanford.edu/data/soc-Epinions1.txt.gz",
    path: "datasets/raw/soc-Epinions1.txt.gz",
  },
  {
    name: "email-Eu-core-temporal",
    url: "https://snap.stanford.edu/data/email-Eu-core-temporal.txt.gz",
    path: "datasets/raw/email-Eu-core-temporal.txt.gz",
  },
];

for (const dataset of datasets) {
  const target = join(process.cwd(), dataset.path);
  mkdirSync(dirname(target), { recursive: true });

  if (existsSync(target)) {
    console.log(`${dataset.name}: already downloaded`);
    continue;
  }

  console.log(`${dataset.name}: downloading`);
  const response = await fetch(dataset.url);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download ${dataset.url}: ${response.status}`);
  }

  await pipeline(response.body, createWriteStream(target));
  console.log(`${dataset.name}: saved to ${dataset.path}`);
}

