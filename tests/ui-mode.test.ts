import { expect, it } from "vitest";
import { modeOfSearch, modeOnPop, switchTo, urlOfMode } from "../lib/ui/mode";

it("mode from the URL", () => {
  expect(modeOfSearch("?edit=1")).toBe("edit");
  expect(modeOfSearch("")).toBe("view");
  expect(modeOfSearch("?edit=0")).toBe("view");
  expect(modeOfSearch("?x=2&edit=1")).toBe("edit");
});
it("URL per mode and switch target", () => {
  expect(urlOfMode("view")).toBe("/");
  expect(urlOfMode("edit")).toBe("/?edit=1");
  expect(switchTo("view", "edit")).toBe("/?edit=1");
  expect(switchTo("edit", "view")).toBe("/");
  expect(switchTo("edit", "edit")).toBeNull();
});
it("popstate follows the address on / only", () => {
  expect(modeOnPop("/", "?edit=1", "view")).toBe("edit");
  expect(modeOnPop("/", "", "edit")).toBe("view");
  expect(modeOnPop("/export", "", "edit")).toBe("edit");
});
