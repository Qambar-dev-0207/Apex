"""
WebFetch — pull a specific URL's content and return clean text.

Distinct from `web_search` (which returns ranked SERP results):
  - web_search:  "find me pages about X"
  - web_fetch:   "give me the content of https://..."

Security:
  - SSRF protection: blocks private/loopback/link-local/metadata IPs
  - Scheme whitelist: only http/https
  - Body size cap: 1.5 MB max
  - Output cap: 20 000 chars
"""

import re
import socket
import ipaddress
import asyncio
from typing import Dict, Any, Optional
from urllib.parse import urlparse, urljoin

import httpx


# RFC 1918 + loopback + link-local + cloud metadata ranges that must never be fetched
_BLOCKED_NETWORKS = [
    ipaddress.ip_network("127.0.0.0/8"),      # loopback
    ipaddress.ip_network("::1/128"),           # IPv6 loopback
    ipaddress.ip_network("10.0.0.0/8"),        # private
    ipaddress.ip_network("172.16.0.0/12"),     # private
    ipaddress.ip_network("192.168.0.0/16"),    # private
    ipaddress.ip_network("169.254.0.0/16"),    # link-local / AWS IMDS
    ipaddress.ip_network("fd00::/8"),          # IPv6 ULA
    ipaddress.ip_network("fe80::/10"),         # IPv6 link-local
    ipaddress.ip_network("0.0.0.0/8"),         # "this" network
    ipaddress.ip_network("100.64.0.0/10"),     # carrier-grade NAT
]

_BLOCKED_HOSTNAMES = frozenset({
    "localhost", "localhost.localdomain", "metadata.google.internal",
    "169.254.169.254",                         # AWS / GCP IMDS
    "metadata", "instance-data",
})


def _ip_is_blocked(ip_str: str) -> bool:
    clean = (ip_str or "").split("%", 1)[0].strip()
    addr = ipaddress.ip_address(clean)
    return (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
        or any(addr in net for net in _BLOCKED_NETWORKS)
    )


def _is_ssrf_target(hostname: str) -> bool:
    """Return True if hostname is blocked or resolves to a private/internal IP."""
    h = (hostname or "").lower().split(":")[0].strip("[]")
    if not h or h in _BLOCKED_HOSTNAMES or h.endswith(".internal") or h.endswith(".local"):
        return True
    try:
        return _ip_is_blocked(h)
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(h, None)
        for info in infos:
            ip_candidate = info[4][0]
            try:
                if _ip_is_blocked(ip_candidate):
                    return True
            except ValueError:
                return True
    except socket.gaierror:
        # Unresolvable hostnames cannot reach private network via local DNS rebinding; fail on connect.
        pass
    return False


def validate_url_ssrf(url: str, require_scheme: bool = True) -> Optional[str]:
    """
    Validate an outbound HTTP(S) URL against SSRF rules.
    Returns an error string if blocked/invalid, else None.
    """
    if not url or not isinstance(url, str) or not url.strip():
        return "empty url"
    try:
        parsed = urlparse(url.strip())
    except Exception as e:
        return f"bad url: {e}"
    scheme = (parsed.scheme or "").lower()
    if require_scheme and scheme not in ("http", "https"):
        return f"unsupported scheme: {scheme or '(none)'}"
    hostname = parsed.hostname or ""
    if not hostname:
        return "missing hostname"
    if _is_ssrf_target(hostname):
        return "request to private/internal address blocked"
    return None


class WebFetchTool:
    DEFAULT_TIMEOUT = 20.0
    MAX_BYTES = 1_500_000       # ~1.5 MB hard cap
    MAX_OUTPUT_CHARS = 20_000

    USER_AGENT = (
        "Mozilla/5.0 (compatible; APEX-WebFetch/1.0; "
        "+https://apex-os.local)"
    )

    async def afetch(
        self, url: str, max_chars: Optional[int] = None
    ) -> Dict[str, Any]:
        if not url or not url.strip():
            return {"success": False, "error": "empty url", "output": ""}
        url = url.strip()
        if "://" not in url:
            url = "https://" + url
        ssrf_err = validate_url_ssrf(url)
        if ssrf_err:
            return {"success": False, "error": ssrf_err}

        try:
            current_url = url
            max_redirects = 5
            async with httpx.AsyncClient(
                timeout=self.DEFAULT_TIMEOUT,
                follow_redirects=False,
                headers={"User-Agent": self.USER_AGENT},
            ) as client:
                resp = None
                for _ in range(max_redirects + 1):
                    resp = await client.get(current_url)
                    if resp.is_redirect and resp.headers.get("location"):
                        next_url = urljoin(current_url, resp.headers["location"])
                        redir_err = validate_url_ssrf(next_url)
                        if redir_err:
                            return {"success": False, "error": f"redirect blocked ({redir_err})"}
                        current_url = next_url
                        continue
                    break
                else:
                    return {"success": False, "error": "too many redirects"}
                resp.raise_for_status()
                url = str(resp.url)
                ctype = resp.headers.get("content-type", "").lower()
                raw = resp.content[: self.MAX_BYTES]
        except httpx.HTTPStatusError as e:
            return {"success": False, "error": f"HTTP {e.response.status_code}"}
        except Exception as e:
            return {"success": False, "error": str(e)}

        # binary types we won't try to decode
        if any(
            t in ctype
            for t in ("image/", "audio/", "video/", "application/octet-stream")
        ):
            return {
                "success": True,
                "output": f"[binary content, type={ctype}, bytes={len(raw)}] {url}",
                "url": url,
                "content_type": ctype,
            }

        text = raw.decode("utf-8", errors="ignore")

        # Markdown / json / plain — keep as-is
        if "html" not in ctype and "xml" not in ctype:
            cap = max_chars or self.MAX_OUTPUT_CHARS
            return {
                "success": True,
                "output": text[:cap],
                "url": url,
                "content_type": ctype,
            }

        cleaned = self._html_to_text(text)
        cap = max_chars or self.MAX_OUTPUT_CHARS
        return {
            "success": True,
            "output": cleaned[:cap],
            "url": url,
            "content_type": ctype,
            "truncated": len(cleaned) > cap,
        }

    def fetch(self, url: str, max_chars: Optional[int] = None) -> Dict[str, Any]:
        try:
            return asyncio.run(self.afetch(url, max_chars))
        except RuntimeError:
            loop = asyncio.new_event_loop()
            try:
                return loop.run_until_complete(self.afetch(url, max_chars))
            finally:
                loop.close()

    @staticmethod
    def _html_to_text(html: str) -> str:
        # Strip scripts/styles entirely (incl. content)
        html = re.sub(r"<script\b[^>]*>.*?</script>", " ", html, flags=re.I | re.S)
        html = re.sub(r"<style\b[^>]*>.*?</style>", " ", html, flags=re.I | re.S)
        # Replace block elements with newlines so structure survives
        html = re.sub(
            r"</(p|div|li|h[1-6]|tr|br|article|section)>",
            "\n", html, flags=re.I,
        )
        html = re.sub(r"<br\s*/?>", "\n", html, flags=re.I)
        # Drop all remaining tags
        text = re.sub(r"<[^>]+>", " ", html)
        # Decode common entities
        for k, v in {
            "&nbsp;": " ", "&amp;": "&", "&lt;": "<",
            "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'",
        }.items():
            text = text.replace(k, v)
        text = re.sub(r"[ \t]+", " ", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        return text.strip()
