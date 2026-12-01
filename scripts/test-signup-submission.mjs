import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createSubmitGuard, signUpOutcome } from "../lib/authSubmission.ts";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

function loadPortfolioAuth() {
  const source = readFileSync(new URL("../components/portfolio/PortfolioAuth.tsx", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } });
  const loaded = { exports: {} };
  const localRequire = (id) => (id === "@/components/EditionCover" ? { __esModule: true, default: () => null } : require(id));
  new Function("require", "module", "exports", outputText)(localRequire, loaded, loaded.exports);
  return loaded.exports.default;
}

const PortfolioAuth = loadPortfolioAuth();
const render = (props) => renderToStaticMarkup(React.createElement(PortfolioAuth, {
  mode: "sign-up", setMode() {}, email: "reader@example.com", setEmail() {}, password: "secret1", setPassword() {},
  authMessage: "", authPending: false, signUpSentTo: null, onSubmit() {}, initialEditionId: "", authCovers: [], ...props,
}));

const idle = render({});
assert.match(idle, /<form/);
assert.match(idle, /<button type="submit">Create free account<\/button>/);

const pending = render({ authPending: true });
assert.match(pending, /<button type="submit" disabled="">/, "submit is disabled while the request is in flight");

const failed = render({ authMessage: "Password should be at least 6 characters." });
assert.match(failed, /<form/, "a failed request keeps the form");
assert.match(failed, /<button type="submit">/, "and keeps submit enabled");
assert.match(failed, /Password should be at least 6 characters\./);

const sent = render({ email: "edited@example.com", signUpSentTo: "reader@example.com" });
assert.doesNotMatch(sent, /<form/, "no form after a successful sign-up");
assert.doesNotMatch(sent, /type="submit"/, "no submit button after a successful sign-up");
assert.doesNotMatch(sent, /<input/);
assert.match(sent, /Check your email/);
assert.match(sent, /reader@example\.com/, "shows the address that was submitted");
assert.doesNotMatch(sent, /edited@example\.com/);
assert.doesNotMatch(sent, /we sent/i, "does not promise an email, since existing accounts get the same response");

assert.deepEqual(signUpOutcome({ message: "Rate limited" }, false), { kind: "error", message: "Rate limited" });
assert.deepEqual(signUpOutcome(null, false), { kind: "check-email" });
assert.deepEqual(signUpOutcome(null, true), { kind: "signed-in" });

const guard = createSubmitGuard();
let calls = 0;
let release;
const first = guard(() => { calls += 1; return new Promise((resolve) => { release = resolve; }); });
const second = await guard(async () => { calls += 1; });
assert.equal(second, undefined, "a submit during an in-flight request is dropped");
assert.equal(calls, 1);
release("done");
assert.equal(await first, "done");

await assert.rejects(guard(async () => { calls += 1; throw new Error("network"); }));
await guard(async () => { calls += 1; });
assert.equal(calls, 3, "a failed request releases the guard so the form can be resubmitted");

console.log("Sign-up hides the form after success, blocks double submits, and stays usable after errors.");
