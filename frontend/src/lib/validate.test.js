import { describe, expect, it } from "vitest";
import { bdPhoneError, cvFileError, CV_MAX_BYTES, emailError, hasBangla } from "./validate";

const file = (name, size) => ({ name, size });

describe("cvFileError", () => {
  it("accepts PDF, DOCX and TXT up to 5 MB", () => {
    expect(cvFileError(file("cv.pdf", 1000))).toBe("");
    expect(cvFileError(file("My CV.DOCX", 2e6))).toBe("");
    expect(cvFileError(file("cv.txt", CV_MAX_BYTES))).toBe("");
  });
  it("rejects a missing file", () => expect(cvFileError(null)).toMatch(/choose your cv/i));
  it("rejects the wrong file type", () => {
    expect(cvFileError(file("photo.jpg", 100))).toMatch(/pdf, docx or txt/i);
    expect(cvFileError(file("cv.pdf.exe", 100))).toMatch(/can't be read/i);
    expect(cvFileError(file("", 100))).toMatch(/can't be read/i);
  });
  it("rejects an empty file", () => expect(cvFileError(file("cv.pdf", 0))).toMatch(/empty/i));
  it("rejects a very large file and says how big it is", () => expect(cvFileError(file("cv.pdf", 12 * 1048576))).toMatch(/12\.0 MB.*5 MB/));
  it("handles a Bangla file name", () => expect(cvFileError(file("আমার-সিভি.pdf", 5000))).toBe(""));
});

describe("emailError", () => {
  it("accepts normal addresses (with spaces around)", () => {
    expect(emailError("rafi@gmail.com")).toBe("");
    expect(emailError("  a.b+c@uni.edu.bd ")).toBe("");
  });
  it.each([["", /enter your email/i], ["   ", /enter your email/i], ["rafi", /look right/i], ["rafi@", /look right/i], ["@x.com", /look right/i],
    ["a b@x.com", /look right/i], ["a@x.c", /look right/i], ["আমি@x.com", ""], [null, /enter/i], [`${"a".repeat(250)}@x.com`, /look right/i]])(
    "%s", (v, want) => { if (want === "") expect(emailError(v)).toBe(""); else expect(emailError(v)).toMatch(want); });
});

describe("bdPhoneError", () => {
  it.each(["01712345678", "+8801712345678", "8801912345678", "017-1234-5678", "0171 234 5678"])("accepts %s", (v) => expect(bdPhoneError(v)).toBe(""));
  it.each(["", "12345", "01212345678", "0171234567", "017123456789", "abc", "০১৭১২৩৪৫৬৭৮"])("rejects %s", (v) => expect(bdPhoneError(v)).not.toBe(""));
});

describe("hasBangla", () => {
  it("finds Bangla letters", () => { expect(hasBangla("সোনারহরিণ")).toBe(true); expect(hasBangla("Sonarhorin ১")).toBe(true); expect(hasBangla("hello")).toBe(false); expect(hasBangla(null)).toBe(false); });
});
