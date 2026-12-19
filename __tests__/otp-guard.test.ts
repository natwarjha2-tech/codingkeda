/**
 * Unit tests — email login code protection (app/lib/otp-guard.ts).
 */
import { MAX_WRONG, clearWrongOtp, newOtp, otpLocked, recordWrongOtp, sendEmailLimiter } from "@/app/lib/otp-guard";

describe("otp-guard", () => {
  it("makes 6-digit codes", () => {
    for (let i = 0; i < 200; i++) expect(newOtp()).toMatch(/^\d{6}$/);
  });

  it(`locks an email after ${MAX_WRONG} wrong codes`, () => {
    const email = "kid1@test.com";
    expect(otpLocked(email)).toBe(false);
    for (let i = 1; i < MAX_WRONG; i++) {
      expect(recordWrongOtp(email)).toBe(false);
      expect(otpLocked(email)).toBe(false);
    }
    expect(recordWrongOtp(email)).toBe(true); // the last allowed try
    expect(otpLocked(email)).toBe(true);
  });

  it("a new code (or a correct one) gives fresh tries", () => {
    const email = "kid2@test.com";
    for (let i = 0; i < MAX_WRONG; i++) recordWrongOtp(email);
    expect(otpLocked(email)).toBe(true);
    clearWrongOtp(email);
    expect(otpLocked(email)).toBe(false);
  });

  it("does not affect other emails", () => {
    for (let i = 0; i < MAX_WRONG; i++) recordWrongOtp("kid3@test.com");
    expect(otpLocked("kid4@test.com")).toBe(false);
  });

  it("limits codes sent to one email", () => {
    const email = "kid5@test.com";
    for (let i = 0; i < 5; i++) expect(sendEmailLimiter.check(email)).toBe(true);
    expect(sendEmailLimiter.check(email)).toBe(false);
  });
});
