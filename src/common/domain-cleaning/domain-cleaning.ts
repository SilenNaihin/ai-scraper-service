// NOTE: IMPORTANT! Don't use the 'global' (/g) flag in regex objects used with test().
// The 'global' flag makes Regex objects stateful, which causes issues when reusing them.

import { assertThat } from "../assert";
import { mapOrNull } from "../general-helpers";
import { DOMAIN_SUFFIX_EXCLUDE, DOMAIN_SUFFIX_INCLUDE } from "./suffix-lists";

// https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/RegExp/test
const NAME_REGEX = /^[a-zA-Z0-9 \-\.\(\)"']+$/;
const MULTI_SPACE_REGEX = / {2}/;

export function isValidPersonName(name: string): boolean {
  if (name.trim().length === 0) {
    return false;
  }

  return NAME_REGEX.test(name) && !MULTI_SPACE_REGEX.test(name);
}

const BASIC_DOMAIN_REGEX =
  /^((?!-)[A-Za-z0-9\-]{1,63}(?<!-)\.)+[A-Za-z]{2,24}$/;
export function isValidDomainFormat(maybeDomain: string): boolean {
  return BASIC_DOMAIN_REGEX.test(maybeDomain);
}

function fromBack<T>(arr: T[], index: number): T {
  return arr[arr.length - 1 - index];
}

function rootDomain(validDomain: string): string {
  const sections: string[] = validDomain.split(".");
  assertThat(
    "A valid domain will always have at least two valid sections.",
    sections.length >= 2
  );

  let domainChecking: string = fromBack(sections, 0);

  for (let i = 1; i < sections.length; ++i) {
    domainChecking = fromBack(sections, i) + "." + domainChecking;
    const isSuffix: boolean =
      DOMAIN_SUFFIX_INCLUDE.has(domainChecking) &&
      !DOMAIN_SUFFIX_EXCLUDE.has(domainChecking);

    if (!isSuffix) {
      return domainChecking;
    }
  }

  return domainChecking;
}

function extractDomainFromUrl(maybeUrl: string): string | null {
  const parsed: URL | null = URL.parse(maybeUrl);
  return parsed ? parsed.hostname : null;
}

function extractDomainFromString(rawDomainOrUrl: string): string | null {
  const trimmed = rawDomainOrUrl.trim().toLowerCase();
  const extracted: string | null = extractDomainFromUrl(trimmed);

  if (extracted && isValidDomainFormat(extracted)) {
    return extracted;
  }

  if (isValidDomainFormat(trimmed)) {
    return trimmed;
  }

  return null;
}

export function getValidRootDomain(rawDomainOrUrl: string): string | null {
  return mapOrNull(extractDomainFromString(rawDomainOrUrl), rootDomain);
}

const BASIC_EMAIL_REGEX = /^[^ @]+@([^ @]+)$/;
export function isValidEmailFormat(email: string): boolean {
  const results = BASIC_EMAIL_REGEX.exec(email);

  if (!results) {
    return false;
  }

  // results[0] === results.input === the full string
  return isValidDomainFormat(results[1]);
}
