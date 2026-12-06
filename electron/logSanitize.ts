// Client.txt lines can contain server addresses ("Connecting to instance
// server at 1.2.3.4:6112"). Anything ExileXP writes to disk from the log
// goes through here first so no address is ever stored.

const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g;
// Bracketed IPv6 with optional port ("[2001:db8::1]:6112").
const IPV6_BRACKETED_RE = /\[[0-9a-fA-F:]*:[0-9a-fA-F:.]*\](?::\d{1,5})?/g;
// Bare IPv6: either all eight groups, or a "::"-compressed form
// ("2001:db8::1"). Deliberately not "a:b:c", which would eat timestamps.
const IPV6_BARE_RE =
	/\b(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}\b|(?:\b[0-9a-fA-F]{1,4}:)+:(?:[0-9a-fA-F]{1,4}(?::[0-9a-fA-F]{1,4})*\b)?/g;

export function stripAddresses(line: string): string {
	return line
		.replace(IPV6_BRACKETED_RE, "<ip>")
		.replace(IPV4_RE, "<ip>")
		.replace(IPV6_BARE_RE, "<ip>");
}
