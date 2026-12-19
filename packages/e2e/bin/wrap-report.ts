/**
 * Makes a Playwright or Vitest HTML report work as a GitHub pull request artifact.
 *
 * Artifacts are a single HTML file, shown in a sandboxed iframe without network
 * or storage access. `<script>` elements don't run there (as of December 2026),
 * although inline event handlers do:
 * https://github.com/orgs/community/discussions/214960
 *
 * Usage: node wrap-report.ts <report directory> <output file>
 */
import fs from "node:fs/promises";
import path from "node:path";

declare global {
  var isReportPrepared: boolean | undefined;
}

/** Runs in the report, before its own scripts. Must be self-contained. */
const prepareReport = (images: Record<string, string>) => {
  globalThis.isReportPrepared = true;

  // Accessing storage throws in a sandboxed iframe
  try {
    localStorage.getItem("");
  } catch {
    const items = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      value: {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => {
          items.set(key, value);
        },
        removeItem: (key: string) => {
          items.delete(key);
        },
      },
    });
  }

  // Playwright loads attachments from data/, as a relative or an absolute URL
  const resolveImage = (url: string) => {
    const file = /(?:^|\/)(data\/[^/?#]+)/.exec(url)?.[1];
    return (file && images[file]) ?? url;
  };

  HTMLImageElement.prototype.setAttribute = function (name, value) {
    Element.prototype.setAttribute.call(
      this,
      name,
      name === "src" ? resolveImage(value) : value,
    );
  };

  Object.defineProperty(HTMLImageElement.prototype, "src", {
    set(this: HTMLImageElement, value: string) {
      this.setAttribute("src", value);
    },
  });
};

/** Runs from an event handler. Must be self-contained. */
const runInertScripts = () => {
  if (globalThis.isReportPrepared) {
    return;
  }

  for (const inert of document.querySelectorAll("script")) {
    const script = document.createElement("script");
    for (const { name, value } of inert.attributes) {
      script.setAttribute(name, value);
    }
    // Run in order, including modules
    script.async = false;
    script.textContent = inert.textContent;
    inert.replaceWith(script);
  }

  // Playwright renders on load, which has already fired
  const load = document.createElement("script");
  load.type = "module";
  load.async = false;
  load.textContent = 'window.dispatchEvent(new Event("load"))';
  document.body.append(load);
};

const readImages = async (reportDir: string) => {
  const images: Record<string, string> = {};

  // spellchecker:ignore-next-line
  // Screenshots are always PNGs
  for await (const file of fs.glob("data/*.png", { cwd: reportDir })) {
    const data = await fs.readFile(path.join(reportDir, file), "base64");
    images[file] = `data:image/png;base64,${data}`;
  }

  return images;
};

const escapeAttribute = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

const wrapReport = async (reportDir: string) => {
  const html = await fs.readFile(path.join(reportDir, "index.html"), "utf8");
  const images = await readImages(reportDir);

  const head = /<head[^>]*>/i.exec(html);
  if (!head) {
    throw new Error(`No <head> in ${reportDir}/index.html`);
  }
  const headEnd = head.index + head[0].length;

  const wrapped = [
    html.slice(0, headEnd),
    `<script>(${prepareReport.toString()})(${JSON.stringify(images)})</script>`,
    html.slice(headEnd),
    `<img hidden alt="" src="data:," onerror="${escapeAttribute(`(${runInertScripts.toString()})(); this.remove()`)}">`,
  ].join("");

  // GitHub corrupts \u escapes for control characters, so write them as \x.
  // After an escaped backslash, they're plain text: escape the backslash instead.
  return wrapped.replaceAll(
    /(\\+)u00([01][\da-f])/gi,
    (_match, slashes: string, code: string) =>
      slashes.length % 2 === 1
        ? `${slashes}x${code}`
        : String.raw`${slashes.slice(2)}\x5cu00${code}`,
  );
};

const [reportDir, outputFile] = process.argv.slice(2);
if (!reportDir || !outputFile) {
  throw new Error("Usage: wrap-report.ts <report directory> <output file>");
}

const report = await wrapReport(reportDir);
await fs.mkdir(path.dirname(outputFile), { recursive: true });
await fs.writeFile(outputFile, report);
console.log(
  `Wrote ${outputFile} (${(Buffer.byteLength(report) / 1024 / 1024).toFixed(1)} MB)`,
);
