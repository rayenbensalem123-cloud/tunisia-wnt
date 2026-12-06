import assert from 'node:assert/strict'
import { checkOk, mrzBirthdate, printedBirthdate, looksLikeDocument } from '../lib/mrz-extract.ts'

// ── ICAO 9303 check digit ────────────────────────────────────────────────────
const VAL = c => (c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55)
function checkDigit(data) {
  const total = data.split('').map(VAL).reduce((s, v, i) => s + v * [7, 3, 1][i % 3], 0)
  return String(total % 10)
}

// ── known ICAO 9303 worked example (from the standard) ───────────────────────
// docnum L898902C3 check 6, nat UTO, dob 740812 check 2, sex F, exp 120415 check 9,
// optional ZE184226B check 1, composite check 0 — all from the ICAO spec sample.
const icaoLine2 = 'L898902C36UTO7408122F1204159ZE184226B<<<<<10'
assert.equal(checkDigit('L898902C3'), '6', 'docnum check digit')
assert.equal(checkDigit('740812'), '2', 'dob check digit')
assert.equal(checkDigit('120415'), '9', 'expiry check digit')
assert.equal(checkOk(icaoLine2.slice(0, 10)), true, 'docnum group ok')
assert.equal(checkOk(icaoLine2.slice(13, 20)), true, 'dob group ok')
assert.equal(checkOk(icaoLine2.slice(21, 28)), true, 'expiry group ok')

// ── synthetic Tunisian TD3 passport ──────────────────────────────────────────
function makeMrz({ surname, given, nat, docnum, yymmddDob, sex, yymmddExp, issuing }) {
  // line1: P<ISS surname<<given padded to 44
  let l1 = `P<${issuing}${surname}<<${given}`.replace(/\s/g, '<').toUpperCase()
  l1 = l1.padEnd(44, '<').slice(0, 44)
  // line2 parts
  const doc = (docnum + '<'.repeat(9)).slice(0, 9)
  const docChk = checkDigit(doc)
  const dobChk = checkDigit(yymmddDob)
  const expChk = checkDigit(yymmddExp)
  const personal = '<'.repeat(14)
  // composite check over doc(10) + dob(7) + exp(7) + personal(14)
  const composite = checkDigit(doc + docChk + yymmddDob + dobChk + yymmddExp + expChk + personal)
  let l2 = doc + docChk + nat + yymmddDob + dobChk + sex + yymmddExp + expChk + personal + composite
  l2 = l2.padEnd(44, '<').slice(0, 44)
  return { l1, l2, full: l1 + '\n' + l2 }
}

const mrz = makeMrz({ surname: 'ERHAOUBI', given: 'AHLEM', nat: 'TUN', issuing: 'TUN', docnum: 'K1234567', yymmddDob: '040622', sex: 'F', yymmddExp: '291231' })

// synthetic doc number 'K1234567' -> 9 chars 'K1234567<', our checkDigit uses '<'=0 value... verify roundtrip
const got = mrzBirthdate(mrz.full)
assert.ok(got, 'MRZ found in synthetic document')
assert.equal(got.birthdate, '2004-06-22', 'birthdate from MRZ')
assert.equal(got.verified, true, 'all check digits agree -> verified')

// century split at 30 for birthdates
const old = makeMrz({ surname: 'BOUKHRISS', given: 'ZAYNEB', nat: 'TUN', issuing: 'TUN', docnum: 'K7654321', yymmddDob: '950101', sex: 'F', yymmddExp: '291231' })
assert.equal(mrzBirthdate(old.full).birthdate, '1995-01-01', 'yy<=30 -> 20xx split; 95 -> 19xx')

// OCR noise in the NAME field must not break check digits (line-2 check digits don't cover line 1 names)
const noisyName = mrz.l1.replace(/ERHAOUBI/, 'ERHAOUBIKXK') + '\n' + mrz.l2
const gotNoisy = mrzBirthdate(noisyName)
assert.ok(gotNoisy, 'noisy name still finds MRZ')
assert.equal(gotNoisy.birthdate, '2004-06-22', 'noisy name, correct dob')

// a corrupted check digit must NOT be reported verified
const corrupt = mrz.l1 + '\n' + mrz.l2.replace(/^(.{19})\d/, (s, p) => p + (Number(mrz.l2[19]) === 9 ? 0 : Number(mrz.l2[19]) + 1))
const gotCorrupt = mrzBirthdate(corrupt)
assert.ok(gotCorrupt, 'still a candidate')
assert.equal(gotCorrupt.verified, false, 'bad dob check digit -> not verified')
assert.ok(gotCorrupt.score < 3, 'score < 3')

// invalid calendar day rejected (e.g. 31 Feb)
const feb31 = makeMrz({ surname: 'X', given: 'Y', nat: 'TUN', issuing: 'TUN', docnum: 'K1', yymmddDob: '040231', sex: 'F', yymmddExp: '291231' })
// rebuild without validation inside makeMrz... it just strings; check extractor rejects
assert.equal(mrzBirthdate(feb31.full), null, '31 Feb rejected')

// ── printed-page fallback ────────────────────────────────────────────────────
const printed = `REPUBLIQUE TUNISIENNE PASSEPORT\nNom: ELOUZI Prenoms: SABRINE\nDate de naissance 14.05.2003\nDate d'expiration 02.03.2029\nLieu de naissance TUNIS`
assert.equal(printedBirthdate(printed), '2003-05-14', 'first complete printed date is the DOB')
assert.equal(printedBirthdate(printed.replace(/14\.05\.2003/, '99.99.9999')), null, 'invalid first match is rejected, not skipped (MRZ is the reliable path)')
assert.equal(looksLikeDocument(printed), true, 'recognisable passport page')
assert.equal(looksLikeDocument('a holiday photo of a beach'), false, 'not a document')

console.log('MRZ extraction unit tests passed')
