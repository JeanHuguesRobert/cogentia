import {readFile} from "node:fs/promises";

// Compose the existing browser stdlib and reviewed local adapter. The page
// provides observations, not executable recipes to the assistant.
export async function wikiGuideExpression(after=0) {
  if (!Number.isSafeInteger(after) || after < 0) throw Error("Invalid Wiki observation cursor");
  const [navigationSource, adapterSource] = await Promise.all([
    readFile(new URL("../../../browser-stdlib/navigation.js", import.meta.url), "utf8"),
    readFile(new URL("../../../browser-stdlib/adapters/cooperative-wiki.js", import.meta.url), "utf8"),
  ]);
  return navigationSource+"\n"+adapterSource+"\nwindow.__cogentiaNavigationAssistant.adapters.cooperativeWiki.guide("+after+")";
}
