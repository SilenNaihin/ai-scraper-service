# Diving Deeper into Proxies

We turn to scraping when we want to automate the process of getting data from the web. The alternative is hiring humans to go on websites and extract the data by hand, which is expensive and time-consuming.

The issue is, websites really don't want you to take their data and put up a bunch of barriers to prevent you from doing so. Proxies are how we get around these barriers.

It's not necessary to know this to use or build a [`scraper`](../writing/job-scraper.md). But if you'd like a deeper dive on the mechanics behind proxies, this is for you.

**Why use proxies?** When scraping at scale, sites will throttle or block your IP.

- **Distribute load**: Spread requests across multiple IPs to avoid rate limits
- **Avoid detection**: Make traffic look like it's from different sources, not one automated scraper
- **Geographic access**: Appear to be browsing from specific regions to access location-specific content

## Table of Contents

1. [Our Proxy Implementation](#our-proxy-implementation)
2. [How Proxies Work](#how-proxies-work) - Technical fundamentals
   - [Network Protocols & Request Flow](#network-protocols--request-flow)
   - [The Complete Request Journey](#the-complete-request-journey)
3. [Types of Proxies](#types-of-proxies) - Understanding your options
   - [Standard Proxies (Datacenter)](#standard-proxies-datacenter)
   - [Residential Proxies (Static)](#residential-proxies-static)
   - [Rotating Residential Proxies](#rotating-residential-proxies)
4. [Proxy Management Strategies](#proxy-management-strategies) - Using them effectively
   - [Rotation Strategies](#rotation-strategies)
   - [Performance & Concurrency](#performance--concurrency)
   - [Geographic & Network Targeting](#geographic--network-targeting)
5. [Detection & Evasion](#detection--evasion) - Staying under the radar
   - [Anonymity & Header Handling](#anonymity--header-handling)
   - [Browser Fingerprinting](#browser-fingerprinting)
   - [Anti-Bot Systems](#anti-bot-systems)
6. [Alternative Approaches](#alternative-approaches) - When to use managed services
   - [When to Consider Upgrading](#when-to-consider-upgrading)
   - [Proxies vs Managed Scraping Services](#proxies-vs-managed-scraping-services)

## Our Proxy Implementation

Let's start with a practical example by looking at how our scraper handles proxies, and go into depth afterwards.

We start with the configuration structure in [`src/scraper_config.py`](src/scraper_config.py):

```python
@dataclass
class ProxyProfile:
    username: str
    password: str
    url: str

    def to_proxy_settings(self) -> ProxySettings:
        return {
            "username": self.username,
            "password": self.password,
            "server": self.url,
        }
```

This converts every proxy profile into Playwright's `ProxySettings`
format so that we can pass it directly to `browser.new_context()`, which will route all requests from that browser context through the specified proxy. The `url` field contains the full proxy endpoint (like `http://142.111.48.253:7030`), while the username/password handle authentication.

We use **sticky sessions** with our proxy: each browser context uses a consistent proxy (currently the first profile in our config), and maintains that same proxy for all work units in that context ([`src/scraper_engine.py` lines 657-660](src/scraper_engine.py#L657-L660)).

```python
# Deterministic selection - uses first proxy for context reuse predictability
proxy_settings = scraper.proxy_config.profiles[0].to_proxy_settings()

context_options: BrowserContextOptions = {
    "viewport": {"width": 1280, "height": 720},
    "proxy": proxy_settings,  # Proxy assigned here
    "user_agent": user_agent,
    "locale": locale,
    "timezone_id": timezone_id,
    "ignore_https_errors": True
}
```

The "sticky" part comes into play in [`src/scraper_engine.py` lines 365-376](src/scraper_engine.py#L365-L376), where the same context/proxy processes multiple work units:

```python
# Same page = same context = same proxy for all work units
while tab.work_units_left:
    work_unit = tab.work_units_left.pop()
    result = await scraper_impl.process_work_unit(
        tab.page,  # Reusing the same page/context/proxy
        work_unit,
        tab.task_desc.scrape_task.args
    )
    results.append(result)

# Tab marked inactive but page/context kept alive for reuse
tab.mark_inactive()
```

This gives us session consistency (cookies, storage, same IP) with a consistent proxy.
The configuration supports swapping proxies when needed. However, a more advanced
system should probably implement proxy rotation in order to remain maximally
robust. See [Rotation Strategies](#rotation-strategies) below for details on why
sticky sessions work well for our use case.

## How Proxies Work

To understand why proxies behave the way they do—and why some get blocked while others don't—we need to look at what actually happens when you route a request through a proxy server.

### Network Protocols & Request Flow

When you're debugging why a proxy got blocked or why your scraper is slow, you're really debugging network protocols. The OSI model defines 7 layers of networking, but for proxies, only 5 matter:

**The OSI Layers that matter for proxies:**

```
Layer 7 (Application):  HTTP/HTTPS - Your actual web requests
Layer 6 (Presentation): TLS - Encryption that protects your data
Layer 5 (Session):      Session management - Coordinating client & server sessions
Layer 4 (Transport):    TCP - Reliable delivery of packets
Layer 3 (Network):      IP - Your IP address (what proxies mask)

Layer 2 (Data Link):    MAC addresses, Ethernet/WiFi frames - Gets packets between your computer and router, then router to router across the internet. The proxy doesn't see or care about this layer.
Layer 1 (Physical): Ethernet cables, WiFi radio waves, electrical signals - the actual physical transmission medium. Completely transparent to proxies.
```

The reason these five layers matter: **proxies sit at and between them**. The proxy receives packets with your IP address (Layer 3), terminates your TCP connection (Layer 4), manages separate sessions for client↔proxy and proxy↔server (Layer 5), and forwards requests with the proxy's IP. It decides how much it can see of your application data (Layer 7) based on whether you're using encryption (Layer 6).

Let's trace what actually happens when your scraper makes a request through a proxy.

#### Layer 3: IP - The Protected Pathway

Think of the internet as a massive shipping facility. Every packet traveling through it has a label showing where it came from (source IP) and where it's going (destination IP). This layer is about the physical pathways packets take.

**Without a proxy:**

```
Your request packet:
Source IP: 203.0.113.45 (your home IP)
Destination IP: 142.250.185.46 (Google)

Google sees: Request from 203.0.113.45
Google responds to: 203.0.113.45
```

**With a proxy:**

```
Your request to proxy:
Source IP: 203.0.113.45 (your home IP)
Destination IP: 142.111.48.253 (proxy server)

Proxy's request to Google:
Source IP: 142.111.48.253 (proxy's IP)  ← The swap happens here
Destination IP: 142.250.185.46 (Google)

Google sees: Request from 142.111.48.253 (proxy IP)
Google responds to: 142.111.48.253
Proxy forwards response to: 203.0.113.45 (you)
```

The proxy is performing Network Address Translation (NAT) at Layer 3. It receives packets addressed to it, opens them, changes the source IP to its own, and forwards them. When responses come back to the proxy's IP, it maps them back to your connection and forwards them to you.

**Why the proxy's IP type matters for detection:**

Swapping IPs isn't enough—websites also check _what kind_ of IP you're using. Every IP address belongs to an Autonomous System Number (ASN), which identifies the organization that owns that block of IP addresses.

```
AS29802 - HIVELOCITY (Datacenter/Hosting Provider)
AS7922  - Comcast Cable (Residential ISP)
AS13335 - Cloudflare (CDN/Hosting Provider)
```

When a website sees traffic from AS29802 (Hivelocity), they know it's coming from a data center, not someone's home. Real users browse from residential ISPs like Comcast or Verizon, not from hosting providers. This is the first level of bot detection—datacenter ASNs are immediate red flags.

This is why residential proxies (covered in [Types of Proxies](#types-of-proxies)) are harder to detect: they route through real home internet connections with legitimate residential ASNs like AS7922 (Comcast), making them blend in with genuine user traffic.

#### Layer 4: TCP - Establishing the Conveyor Belt

Now we need a reliable way to move data through our pathway. TCP is like a conveyor belt system ensuring packets arrive in order, handling retransmission if something gets lost, and managing the flow rate.

But here's what makes proxies interesting: **you're not building one conveyor belt, you're building two**.

When you make a request through a proxy, you're making two TCP connections:

1. Your browser ↔ Proxy server (first conveyor belt)
2. Proxy server ↔ Target website (second conveyor belt)

This split is why proxies can fail in interesting ways. If the connection from you to the proxy runs smoothly but the connection from proxy to target is slowed, your requests slow down. If the proxy's connection to the target breaks entirely, you get an error even though your connection to the proxy is fine.

**The handshake—turning on the conveyor belt:**

```
# Establishing the connection to the proxy
Client → Proxy: SYN (seq=0)                    # "Can we turn on the belt?"
Proxy → Client: SYN-ACK (seq=0, ack=1)        # "Yes, belt is ready"
Client → Proxy: ACK (seq=1, ack=1)            # "Great, let's start moving data"
# Now we have a working conveyor belt to the proxy
```

This same handshake repeats when the proxy connects to the target. TCP doesn't care about proxies. It's just establishing reliable conveyor belts for moving bytes.

**Window size—controlling belt speed:**

TCP uses a "window size" to control throughput—how much data can be "in flight" (sent but not yet acknowledged):

```
Small window: 65535 bytes (~64KB)
Large window: 1048576 bytes (1MB)
```

TCP breaks the data into small packets (~1460 bytes each). A 64KB window means you can send ~45 packets before waiting for acknowledgment. A 1MB window means ~700 packets.

**The drawback of large windows on unreliable connections:**

The issue isn't total throughput over time but **latency and responsiveness**. Large windows delay problem detection:

```
Reliable connection (0.1% packet loss):
- 1MB window: Send 700 packets → 1 lost → retransmit 1 packet
- Fast detection, minimal delay ✓

Unreliable connection (5% packet loss):
- 1MB window: Send 700 packets (~700ms) → wait for ACKs (~100ms RTT)
  → discover 35 lost after ~800ms → retransmit 35 (~135ms)
  → Total: ~935ms for this batch

- 64KB window: Send 45 packets (~45ms) → wait for ACKs (~100ms RTT)
  → discover 2-3 lost after ~145ms → retransmit immediately (~103ms)
  → Total: ~248ms per batch, but you detect problems 6x faster
```

**The key difference:** Over time, both windows retransmit roughly the same percentage of packets (5% loss rate is 5% regardless of window size). But large windows mean longer waits before discovering what needs retransmission, causing higher latency even if eventual throughput is similar. TCP also responds to packet loss by cutting window size in half, so large windows on bad networks oscillate more dramatically.

In practice, this shows up as pages taking 5-10 seconds to load that should load in under 2 seconds, timeouts on larger responses, and if you're paying per GB for residential proxies, wasted money on retransmitted packets. When evaluating proxy providers, test actual throughput on your target sites, not just whether the IP works.

#### Layer 5: Session - The Warehouse Manager

Now we have two conveyor belts running. But imagine you have 10 browser tabs, each sending requests through the same proxy. How does the proxy know which packages coming back from Google should go to Tab 1 versus Tab 3?

This layer is like a warehouse manager coordinating between multiple conveyor belts. Each tab has its own session (its own belt to the proxy), and the proxy maintains separate sessions (separate belts) to different destinations.

**The coordination challenge:**

```
Your scraper opens 10 tabs, all using the same proxy:

Client Session 1 (Tab 1) ↔ Proxy ↔ Server Session A (google.com)
Client Session 2 (Tab 2) ↔ Proxy ↔ Server Session B (linkedin.com)
Client Session 3 (Tab 3) ↔ Proxy ↔ Server Session C (google.com again)
...

The proxy must track:
- Which client session maps to which server session
- Session state: cookies, auth tokens, keep-alive status
- Timing: when to close idle sessions
- Synchronization: ensuring responses go back to the right client
```

**The session mapping table:**

```python
# The warehouse manager's tracking sheet
session_map = {
    "client_conn_12345": {
        "server_conn": "server_conn_67890",
        "target": "google.com:443",
        "created": 1699564800,
        "last_activity": 1699564820,
        "bytes_sent": 4096,
        "bytes_received": 8192,
        "keep_alive": True
    },
    # ... more session mappings
}

# When client request arrives on connection 12345:
# 1. Look up server_conn_67890
# 2. Forward request to that connection
# 3. When response arrives from server_conn_67890:
# 4. Look up client_conn_12345
# 5. Forward response back to client
```

**Why sticky sessions matter here:**

If you switch proxies mid-session, it's like suddenly swapping out the warehouse manager. The new proxy doesn't have your session mappings; it doesn't have your session state (cookies, auth), client-server session maps, or which connections were supposed to stay open.

```python
# From scraper_engine.py - One proxy per browser context
context = await browser.new_context(proxy=proxy_settings)

# All requests in this context use same proxy = same warehouse manager
await page.goto("https://site.com/page1")  # Manager creates mapping
await page.goto("https://site.com/page2")  # Same manager, knows your session
await page.goto("https://site.com/page3")  # Still same manager

await context.close()  # Manager shuts down all your belts
```

#### Layer 6: TLS - Lockboxes on the Conveyor Belt

We have our conveyor belts running and a warehouse manager coordinating everything. But there's a problem: by default, data traveling over TCP is completely unencrypted. Anyone intercepting the packets can read your passwords, cookies, and page contents in plain text.

TLS (Transport Layer Security) encrypts this data before it travels over the network. Using cryptographic algorithms, TLS scrambles your data into ciphertext that can only be decrypted by the intended recipient who has the correct key. Think of it like this: TCP (Layer 4) is the conveyor belt itself, and TLS is the lockboxes. The belt moves the lockboxes, but only the sender and receiver have keys to decrypt the contents.

**The lockbox setup:**

```
# Client tells proxy to create a tunnel
Client → Proxy:
"CONNECT google.com:443 HTTP/1.1\r\n"         # "Please tunnel me to Google's HTTPS port"
"Host: google.com:443\r\n"                    # "Specifically this host"
"Proxy-Authorization: Basic dXNlcjpwYXNz\r\n"  # "Here's my auth (base64(user:pass))"
"\r\n"

# Proxy confirms tunnel is ready
Proxy → Client:
"HTTP/1.1 200 Connection established\r\n"     # "Success, tunnel is ready"
"\r\n"

# From here, proxy becomes a "dumb pipe" - just forwards bytes
# Your TLS handshake with Google goes through the tunnel
```

The CONNECT method is specifically designed for proxying HTTPS. It tells the proxy "establish a tunnel to this host:port and just forward everything." This is crucial because HTTPS traffic is encrypted and the proxy can't read it, so it just acts as a middleman forwarding bytes back and forth.

**The TCP window size matters here:** Remember TCP's window size controls how many packages can be "in flight" on the belt? With TLS, those packages are now lockboxes. The proxy and anyone else intercepting the connection can see the packets flowing but can't snoop on what's inside. The belt still moves them based on window size, but each one is encrypted:

```
TCP Window: 65535 bytes
# ~64KB of ENCRYPTED data can be on the belt simultaneously
# Proxy sees 64KB of locked boxes moving past, but can't read contents
```

**Exception—packages without lockboxes:**

For plain HTTP (no TLS), packages move on the belt unwrapped:

```
# Plain HTTP - no lockboxes
Client → Proxy: GET http://example.com/page HTTP/1.1
                Cookie: session=abc123
                User-Agent: Mozilla/5.0...

# Proxy can read everything as it passes on the belt
```

HTTPS ensures your packages are locked even as they move through untrusted conveyor systems.

#### Layer 7: HTTP - The Instructions Inside

Now we get to the actual instructions and data being sent. HTTP is the application level protocol that defines what you're asking for and what you're sending.

```
# 1. TCP connection established (Layer 4)
Client ↔ Proxy: TCP handshake complete

# 2. HTTP CONNECT request (Layer 7)
Client → Proxy: "CONNECT google.com:443 HTTP/1.1\r\n..."
Proxy → Client: "HTTP/1.1 200 Connection established\r\n"
# Proxy can see: hostname (google.com) and port (443). That's it.

# 3. TLS handshake THROUGH the proxy (Layer 6)
# Proxy just forwards these encrypted bytes - it can't read them:
Client → Proxy → Google: ClientHello (TLS 1.3, supported ciphers, etc.)
Google → Proxy → Client: ServerHello (chosen cipher, certificate, etc.)
Client → Proxy → Google: ClientFinished (encrypted with session keys)
# TLS session is now established END-TO-END between client and Google

# 4. Application data (Layer 7)
# Everything from here is encrypted, proxy can't see it:
Client → Proxy → Google: [encrypted] GET /search?q=proxies HTTP/1.1
Client → Proxy → Google: [encrypted] Cookie: session=abc123
Google → Proxy → Client: [encrypted] HTTP/1.1 200 OK
Google → Proxy → Client: [encrypted] <html>search results...</html>
```

The proxy is literally just forwarding encrypted bytes. It has no idea what pages you're visiting on google.com, what you're searching for, or what cookies you're sending.

The HTTP layer defines the format of instructions ("GET this page", "POST this data"), but with HTTPS, those instructions travel in TLS lockboxes on TCP's conveyor belt through the proxy's warehouse.

#### Authentication - Proving You're Allowed to Use the Proxy

Every proxy needs to verify you're authorized. Our implementation uses **HTTP Basic Authentication**:

```python
# Our proxy configuration (passed to Playwright)
{
    "username": "yvgzi***",
    "password": "95fchbk36***",
    "server": "http://142.111.48.253:7030"
}
```

**The authentication flow:**

```
1. Browser makes initial request to proxy (no auth header)
   Browser → Proxy: CONNECT google.com:443 HTTP/1.1

2. Proxy challenges for authentication
   Proxy → Browser: HTTP/1.1 407 Proxy Authentication Required
                    Proxy-Authenticate: Basic realm="proxy"

3. Chromium automatically retries with credentials
   Browser → Proxy: CONNECT google.com:443 HTTP/1.1
                    Proxy-Authorization: Basic eXZnemltbng6OTVmY2hiazM2YnB4
   #                                          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   #                                          base64("yvgzi***:95fchbk36***")

4. Proxy validates and allows connection
   Proxy → Browser: HTTP/1.1 200 Connection established
```

When you pass credentials to Playwright's `ProxySettings`, Playwright gives them to Chromium. Chromium handles the 407 challenge-response automatically—you never see this happen, but it's occurring at the protocol level on every new connection.

**Other authentication methods you might see:**

- **IP Allowlisting**: Proxy only accepts connections from specific IPs (no credentials needed)
- **Session tokens**: Time-limited tokens for enterprise setups
- **API keys**: Used by managed scraping services (we'll cover this in [Alternative Approaches](#alternative-approaches))

### The Complete Request Journey

Let's put it all together. When our scraper visits `https://google.com` through proxy `142.111.48.253:7030`, here's the complete journey:

```
1. [Layer 3 - IP] Browser creates IP packets destined for proxy
   Packet headers:
   Source IP: 203.0.113.45 (your IP)
   Destination IP: 142.111.48.253 (proxy IP)
   ✓ Packets routed through internet to proxy

2. [Layer 4 - TCP] Browser opens TCP connection to 142.111.48.253:7030
   Browser → Proxy: SYN
   Proxy → Browser: SYN-ACK
   Browser → Proxy: ACK
   ✓ TCP connection established

3. [Layer 5 - Session] Proxy creates session mapping
   Proxy tracks: client_conn_12345 (your connection)
   Status: Active, waiting for instructions
   ✓ Session ready for requests

4. [Layer 7 - HTTP] Browser sends CONNECT request with auth
   Browser → Proxy:
   "CONNECT google.com:443 HTTP/1.1\r\n"
   "Proxy-Authorization: Basic eXZnemltbng6OTVmY2hiazM2YnB4\r\n"
   "\r\n"

5. [Proxy - Layer 3 & 4] Proxy verifies auth, opens connection to Google
   Layer 3: Creates new IP packets
   Source IP: 142.111.48.253 (proxy IP) ← IP swap happens here
   Destination IP: 142.250.185.46 (Google)

   Layer 4: TCP handshake
   Proxy → google.com:443: SYN, SYN-ACK, ACK
   ✓ Proxy is now connected to Google

6. [Layer 5 - Session] Proxy maps client session to server session
   Session mapping updated:
   client_conn_12345 → server_conn_67890 (Google connection)
   Target: google.com:443
   ✓ Sessions linked

7. [Proxy → Browser] Proxy confirms tunnel is ready
   Proxy → Browser:
   "HTTP/1.1 200 Connection established\r\n"
   "\r\n"

8. [Layer 6 - TLS] Browser establishes encrypted TLS session with Google
   # All of this passes THROUGH proxy, but proxy can't read it:
   Browser → Proxy → Google: ClientHello
   Google → Proxy → Browser: ServerHello, Certificate
   Browser → Proxy → Google: Finished
   ✓ End-to-end encryption established

9. [Layer 7 - HTTPS] Browser sends actual HTTP request (encrypted)
   Browser → Proxy → Google: [encrypted] GET / HTTP/1.1
   Google → Proxy → Browser: [encrypted] HTTP/1.1 200 OK
   Google → Proxy → Browser: [encrypted] <html>...</html>

   # At Layer 5: Proxy uses session mapping to route responses correctly
   # At Layer 3: Each packet has Source: 142.250.185.46 (Google) → Dest: 142.111.48.253 (proxy)
   #             Then proxy rewrites: Source: 142.111.48.253 (proxy) → Dest: 203.0.113.45 (you)

10. [Browser] Browser decrypts response and renders page
```

**With HTTPS, the proxy only knows:**

- You connected to google.com:443
- How many bytes you sent and received
- How long the connection lasted
- Your IP address (203.0.113.45)

In our scraper, Playwright handles all of this automatically when you set `proxy=proxy_settings`. You never have to think about TCP handshakes or TLS. But as you build your own scraper, understanding what's happening under the hood helps you debug when proxies fail or get blocked.

## Types of Proxies

Now that we understand how proxies work at the protocol level, let's talk about what makes different proxy types behave differently. The difference isn't in the protocols (they all use variations of TCP/HTTP/TLS), but in **where the IP address comes from** and **how detectable it is**.

### Standard Proxies (Datacenter)

These are servers sitting in data centers, running proxy software like Squid or Nginx. Here's what our proxy configuration looks like:

```json
{
  "name": "webshare-la-1",
  "url": "http://yvgzi***:95fchbk36***@142.111.48.253:7030",
  "host": "142.111.48.253",
  "port": 7030,
  "username": "yvgzi***",
  "password": "95fchbk36***",
  "notes": "Webshare DC proxy, Los Angeles, United States"
}
```

**How the infrastructure actually works:**

```
Provider owns servers in a data center (like Hivelocity):
├── Physical server: Dell R640 in LA-DC-01 rack              # Real server hardware
├── OS: Ubuntu 20.04 with Squid proxy daemon                 # Squid = open-source proxy software
├── Network: eth0 assigned 142.111.48.253/24 by Hivelocity   # IP address from hosting provider
├── Squid config: auth_param basic program /usr/lib/squid/basic_ncsa_auth  # How to check passwords
├── User database: /etc/squid/users (user:$2y$10$hash...)    # Your username:hashed_password stored here
└── Process: squid3 -D listening on 0.0.0.0:7030            # Squid running on port 7030

What is Squid? It's like nginx or Apache, but specifically for proxying requests.
Think of it as a middleman that forwards your web requests to other servers.

When you connect:
1. Your request hits their server at 142.111.48.253:7030     # Reaches the physical server
2. Squid checks /etc/squid/users for your credentials        # "Is this user/pass valid?"
3. Squid forwards your request using the server's IP          # Forwards to target using 142.111.48.253
4. Target site responds → Squid forwards response back to you # Returns data through same path
```

**Why websites can detect standard proxies:**

The problem is with IP reputation. As mentioned in [Layer 3](#layer-3-ip---the-protected-pathway), websites track Autonomous System Numbers (ASNs), which identify who owns blocks of IP addresses.

Standard proxies also lack "mixed traffic." A real home IP browses Facebook, checks email, watches YouTube. A data center IP only makes lots of HTTP requests often targeting the same website. This pattern is a dead giveaway to websites trying to detect bots.

Standard proxies are cheap ($3-5/month per IP) and fast (data center networking is usually better than home internet) but are easier to detect. For many scraping tasks, especially lenient targets, they work fine.

### Residential Proxies (Static)

Residential proxies route your traffic through real people's home internet connections. Yes, literally using someone's home IP address. The traffic exits through actual residential wires with residential IPs.

**Why they're harder to detect:**

- **ISP reputation**: IP comes from AS7922 (Comcast), a legitimate ISP, not a hosting provider
- **Mixed traffic**: The homeowner is still using their internet normally—browsing Facebook, streaming Netflix—your scraping traffic blends in with real activity
- **Legitimate routing**: Traffic routes through real ISP infrastructure (Comcast's BGP routing, their DNS servers, their network topology)
- **IP stability**: Home IPs don't change often (DHCP leases last weeks/months), so websites see consistent behavior patterns

**How they're actually set up:**

Residential proxy providers partner with homeowners to install small hardware devices (often Raspberry Pis) or software agents. Your scraping traffic exits through the homeowner's real Comcast/Verizon/AT&T connection:

```
├── Real home user: John Doe, 123 Main St, Denver CO
├── Cable modem: 10.5.32.44 (Comcast DHCP assignment) ← Real residential IP
├── Provider installs small device: Raspberry Pi or software agent
├── Device runs proxy server: python3 proxy_daemon.py --port 8080
├── ISP routing: Traffic goes through real Comcast residential infrastructure
└── Provider's network: VPN tunnel from device to provider's gateway

When you connect:
1. Your scraper → Provider's gateway server
2. Gateway routes to John's Raspberry Pi via VPN tunnel
3. Pi makes request from John's real Comcast IP (10.5.32.44)
4. Target website sees: Legitimate Comcast residential IP, Comcast routing, real ISP
```

**How homeowners participate (and get compensated):**

- **Knowingly**: Install proxy app, get paid $5-20/month or free internet service
- **Unknowingly**: Some "free" VPN apps or software bundle residential proxy functionality
- **Business partnerships**: ISPs or mobile carriers sell access to their residential IP pools

The provider manages thousands of these nodes, giving you a pool of real residential IPs.

**The blacklist risk is real:**

If your scraper abuses a residential IP (too many requests, aggressive patterns), websites CAN blacklist it. This affects the actual homeowner. They might get blocked from Netflix, banned from a forum, or face CAPTCHA walls, often without knowing why. Reputable providers mitigate this by:

- Rotating traffic across large IP pools (thousands of nodes) so no single IP gets overused
- Rate limiting per residential IP
- Monitoring for abuse patterns
- Removing burned IPs from rotation

This is why residential proxies are expensive ($10-15/GB)—the infrastructure is complex, providers must compensate homeowners, and they need massive IP pools to prevent burnout.

### Rotating Residential Proxies

Rotating residential proxies work like static residential, but instead of connecting to one specific home, you connect to a gateway that automatically switches between thousands of different residential IPs.

**How the infrastructure works:**

```
Provider's gateway infrastructure:
├── Load balancer: nginx listening on rotating-gateway.com:8080
├── Backend pool: Database tracking 10,000+ active residential nodes
├── Rotation logic (provider configurable):
│   ├── Per-request rotation: Each HTTP request goes to different IP
│   ├── Sticky sessions: Keep same IP for predetermined time (5-10 min), then auto-rotate
│   │   └── Provider handles rotation for you. You just connect, they switch IPs periodically
│   └── Session parameter: Add session ID to get consistent IP across requests
│       └── Example: username-session-abc123:password → all requests with "abc123" use same IP
└── Node selection algorithm:
    1. Check Database for healthy nodes (recently seen, not rate-limited)
    2. Filter by geo requirements (if you specified country/city)
    3. Select least-recently-used node for load balancing
    4. Provider's nginx.conf: upstream backend { server residential_001:8080; server residential_002:8080; ... }
```

When you make a request:

```python
# Your code
response = await page.goto("https://target-site.com")

# What actually happens:
# 1. Request hits nginx gateway at rotating-gateway.com:8080
# 2. Nginx asks db: "Give me a healthy residential node"
# 3. DB returns: "Use residential_4829 (IP 198.51.100.42, Verizon, Seattle)"
# 4. Nginx forwards your request to that Pi
# 5. Pi makes request from 198.51.100.42
# 6. Next request: DB picks different node automatically
```

Rotating residential proxies solve the "too many requests from one IP" problem without requiring you to manually manage rotation logic. The provider handles it. They're the most expensive option ($15-25/GB) but also the hardest to detect and block.

## Proxy Management Strategies

The difference between a scraper that gets blocked after 10 requests and one that runs for hours often comes down to proxy management.

### Rotation Strategies

When you have multiple standard or static residential proxies, **you** need to decide when to switch between them. This is different from rotating residential proxies, where the **provider** handles rotation automatically at their gateway.

**Why rotation matters:** If you make 100 requests from the same IP in quick succession, many sites will throttle or block you. By rotating through multiple IPs, you distribute the load causing each IP to make fewer requests and appear more like normal traffic. If one IP gets blocked, you can switch to another and continue working.

**Rotation strategies you could implement:**

```python
# Time-based rotation: Keep same IP for N requests
current_proxy = random.choice(proxy_pool)
request_count = 0

for url in urls_to_scrape:
    if request_count >= 10:  # Rotate after 10 requests
        current_proxy = random.choice(proxy_pool)
        request_count = 0
    await scrape_with_proxy(url, current_proxy)
    request_count += 1

# Round-robin: Cycle through proxies in order
proxy_index = 0
for url in urls_to_scrape:
    current_proxy = proxy_pool[proxy_index % len(proxy_pool)]
    await scrape_with_proxy(url, current_proxy)
    proxy_index += 1

# Weighted rotation: Send more traffic to better-performing proxies
proxy_weights = {"fast_proxy": 0.6, "medium_proxy": 0.3, "slow_proxy": 0.1}
current_proxy = random.choices(proxy_pool, weights=proxy_weights.values())[0]
```

We use **sticky sessions** with a single proxy configuration. Each browser
context selects the same proxy at creation, then maintains that proxy for all
work units in that context.

```python
# From our implementation (scraper_engine.py lines 657-660)
proxy_settings = scraper.proxy_config.profiles[0].to_proxy_settings()

context_options = {
    "viewport": {"width": 1280, "height": 720},
    # Note that we don't implement the session "stickiness" ourselves.
    # It's handled for us by the proxy provider - we just select the
    # correct URL and port that denotes "sticky sessions".
    "proxy": proxy_settings,
    # ... other options
}

# Same context/proxy used for all work units
while tab.work_units_left:
    work_unit = tab.work_units_left.pop()
    result = await scraper_impl.process_work_unit(tab.page, work_unit, args)
```

This approach gives us:

- **Session consistency**: Same IP throughout multi-step workflows maintains cookies and auth state
- **Bandwidth efficiency**: Reusing the same context allows Playwright to cache resources (images, CSS, JS), reducing redundant downloads

while a manual rotation implementation would give us:

- **Failure isolation**: If one proxy gets blocked, the next context tries a different IP
- **Load distribution**: Random selection spreads requests across all available proxies

**Note:** Manual rotation is different from proxy provider "sticky sessions" where the provider automatically rotates IPs on a
timer (e.g., every 5-10 minutes). In that case, we'd manually control which proxy each context uses rather than relying
on provider-managed rotation. A truly robust system should probably use a mixture of both to ensure both session consistency
*and* failure isolation.

#### Session Management

Session management is about maintaining cookies and authentication state across multiple requests. This is where sticky sessions
really matter.

**The problem:** Many websites track you across requests using cookies. If you log in with IP `142.111.48.253`, then make your next request from IP `198.51.100.42`, the site's cookie won't work—it was issued to the first IP. You'll get logged out or trigger security checks.

At the cost of higher chance of being blocked, sticky sessions allows scrapers:

- Stay logged in across multiple pages
- Maintain shopping carts or session state for longer
- Avoid "suspicious activity" flags from IP hopping

### Performance & Concurrency

Proxies have limits. Understanding them helps you avoid bottlenecks.

- **Thread limits**: How many simultaneous TCP connections per proxy (usually 50-1000). For web scraping, browsers typically open multiple TCP connections, so thread limits roughly equal how many concurrent requests you can make.
- **Bandwidth caps**: Monthly data transfer limits (often unlimited for standard proxies, metered for residential).
- **Rate limiting**: Max requests per second/minute per IP. To prevent abuse and DDoS-like patterns.

**Our implementation controls concurrency:**

```python
# From scraper_engine.py
max_tabs = args.max_tabs  # Configurable via environment variables
ideal_num_per_tab = args.ideal_num_per_tab  # Jobs per browser context

# Each tab uses one proxy, so max_tabs limits concurrent proxy usage
```

If you have 10 proxies and set `max_tabs=20`, you'll have 2 tabs per proxy on average. If each proxy allows 100 concurrent connections and each tab makes 5 concurrent requests, you're using 10 connections per proxy.

```
Concurrent connections per proxy = (max_tabs / num_proxies) × requests_per_tab
10 connections per proxy = (20 tabs / 10 proxies) × 5 requests/tab
```

If you start seeing timeouts or "connection refused" errors, you're probably exceeding your proxies' thread limits.

#### Advanced Proxy Selection

Random selection works for simple cases, but production scrapers need smarter logic. Here are patterns we could have implemented on top of our sticky sessions:

**Performance-based selection:**

```python
def select_best_proxy(self, target_domain: str) -> ProxyProfile:
    # Choose based on historical performance for this domain
    candidates = [p for p in self.profiles if p.success_rate > 0.8]
    return max(candidates, key=lambda p: p.performance_score(target_domain))
```

**Failure isolation:**

```python
def mark_proxy_failed(self, proxy: ProxyProfile, domain: str, error_type: str):
    # Temporarily remove proxy from rotation for this domain
    self.failed_proxies[domain].add((proxy.url, time.time()))

def is_proxy_available(self, proxy: ProxyProfile, domain: str) -> bool:
    # Check if proxy has recovered (5 minute timeout)
    if (proxy.url, _) in self.failed_proxies[domain]:
        if time.time() - failure_time > 300:  # 5 minutes
            self.failed_proxies[domain].remove((proxy.url, failure_time))
            return True
        return False
    return True
```

**Load balancing:**

```python
def get_least_loaded_proxy(self) -> ProxyProfile:
    # Distribute requests evenly across healthy proxies
    return min(self.profiles, key=lambda p: p.active_connections)
```

### Geographic & Network Targeting

Geography matters for proxies, but not always for the reasons you'd expect. It's not just about "looking local" but about how CDNs and ISPs route traffic.

**Why geography affects scraping:**

- **CDN routing**: Cloudflare serves different content from different data centers. A US proxy hits `us-east-1`, an EU proxy hits `eu-west-1`. Different servers = different rate limits, potentially different content
- **Regional restrictions**: Some sites only show certain data to specific countries (GDPR compliance, licensing restrictions)
- **Job sites**: Often show location-specific listings based on your IP's geolocation

Most standard proxy providers let you choose country/city. Residential providers often let you target specific ISPs (Comcast, Verizon, AT&T). This matters more for geo-restricted content than for avoiding detection. The IP type (standard vs residential) matters more for detection than the location.

## Detection & Evasion

You've got proxies working. Requests are rotating. But you're still getting blocked. Why? Because websites have many other ways to detect bots.

Debug as necessary. There's no need to build a battleship for a kayak, hit roadblocks and reference the below as potential ways to upgrade your evasion capabilities.

### Anonymity & Header Handling

Proxies hide your IP, but they can still leak information through HTTP headers. Websites look for these headers to identify proxy users:

```http
# Headers that reveal proxy use:
X-Forwarded-For: 203.0.113.45    # Your real IP (bad proxies leak this)
Via: 1.1 proxy.example.com       # Proxy server name
Proxy-Connection: keep-alive      # Indicates proxy in the chain
```

**Good proxies (called "elite" or "high-anonymous")** strip these headers automatically. Most reputable proxy providers offer elite proxies by default.

**Testing your proxy's anonymity:**

```python
import aiohttp

async with aiohttp.ClientSession() as session:
    proxy_url = "http://username:password@your-proxy:port"
    async with session.get("https://httpbin.org/headers", proxy=proxy_url) as resp:
        headers = await resp.json()
        print(headers)  # Check if any proxy headers leak
```

If you see `X-Forwarded-For` or `Via` in the response, your proxy is leaking information. Switch providers.

### Browser Fingerprinting

Even with a perfect proxy, your browser leaves fingerprints that websites use to track you. Proxies don't help with this—you need browser-level evasion.

**TLS Fingerprinting (JA3/JA4):**

When your browser makes an HTTPS connection, it sends a "ClientHello" message listing supported ciphers, extensions, and TLS versions. This creates a unique fingerprint:

```
JA3 Hash: 772,49200-49196-49192-49188-49172-49162-165-163-161,0-5-10-11-13,23-24-25,0
```

Automated browsers (Chrome via Playwright, Selenium) have different TLS fingerprints than regular Chrome. Websites detect this.

**Solution**: Playwright can't fix this (it's Chromium-level). If you're getting blocked despite good proxies, TLS fingerprinting might be the issue. Consider:

- Using curl_cffi (mimics browser TLS fingerprints)
- Browser profiles with real-browser fingerprints
- Residential proxies (helps mask the automation since traffic mixes with real users)

**Browser Fingerprinting (Canvas, WebGL, Fonts):**

Websites use JavaScript to fingerprint your browser:

```javascript
// Canvas fingerprinting
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d');
ctx.fillText('fingerprint', 10, 10);
const hash = canvas.toDataURL();  // Unique per GPU/driver/font combo

// WebGL fingerprinting
const gl = canvas.getContext('webgl');
const renderer = gl.getParameter(gl.RENDERER);  // GPU model

// Font fingerprinting
const fonts = ['Arial', 'Times New Roman', ...];
// Check which fonts are installed
```

Playwright's headless mode has telltale signs: no GPU rendering, limited fonts, consistent canvas hashes across "different users."

**Our approach**: [Profile warming](src/warmed_profiles.py) partially helps by establishing a legitimate browsing history. But true fingerprint evasion requires:

- Running Playwright in headed mode (real GPU rendering)
- Using real user profiles with real browsing history
- Randomizing viewport sizes, user agents, timezones

**Managed alternatives:** If fingerprinting becomes a major blocker, services like [OxyLabs Web Unblocker](https://oxylabs.io/products/web-unblocker) and Decodo handle fingerprint management for you. They combine residential proxies with automatic browser fingerprint rotation and CAPTCHA solving. The tradeoff is higher cost ($50-200+/month) and giving up low-level control over the browser—but they can bypass protections that would take weeks to implement yourself.

### Anti-Bot Systems

Modern anti-bot systems (Cloudflare, PerimeterX, DataDome) use behavioral analysis. They don't just look at your IP or headers—they watch how you interact with the page.

**What they detect:**

- Mouse movements: Bots move in straight lines. Humans have curves and pauses.
- Timing: Bots navigate pages instantly. Humans read, scroll, pause.
- Event ordering: Bots trigger events in unnatural sequences (like clicking before scrolling)
- Request patterns: 10 pages in 5 seconds from a "new visitor" is suspicious
- Resource loading: What your client actually loads (images, CSS, fonts). Not loading images is a common bandwidth-saving measure for scraping, but can trigger CAPTCHAs since real browsers load all page resources

**Our profile warming helps with this:** By visiting pages manually before scraping, we build up a legitimate history. The anti-bot system sees cookies from previous visits, recognizes the IP as "not brand new," and allows subsequent automated requests.

But there are limits. If you're scraping aggressive targets (banking, e-commerce), even profile warming won't be enough. You'd need:

- Rotating residential proxies (blends with real user traffic)
- Real human solve for initial CAPTCHAs
- Slower scraping speeds (minutes between requests, not seconds)

**Note on Cloudflare:** Cloudflare's protection goes beyond visible CAPTCHAs. Even if you manually solve a Cloudflare CAPTCHA as a human through a proxy, you may still get blocked. Cloudflare runs additional checks (likely browser fingerprinting, TLS fingerprinting, and behavioral analysis) that can detect proxy/automation environments regardless of CAPTCHA completion. If Cloudflare is your blocker, you'll likely need managed services that specialize in Cloudflare bypass.

At that point, you're approaching the complexity where managed scraping services start making sense.

## Alternative Approaches

We've built a foundation with standard proxies and manual rotation. But there are inflection points where other approaches make more sense.

### When to Consider Upgrading

**To Static Residential Proxies:**

- Block rates >50% despite proxy rotation (ASN reputation issues)
- Frequent CAPTCHAs make profile warming impractical
- Need IPs from specific cities/regions hosting providers don't offer

**Cost**: ~$10-15/GB, usually $50-100/month minimum. Worth it when standard proxies simply don't work.

**Note:** Static residential proxies are also excellent for non-automated human use like browsing websites manually, managing social media accounts, accessing geo-restricted content. Since you're using a real residential IP, you get the same experience as a local user without the detection issues datacenter proxies face.

**To Rotating Residential Proxies:**

- Scraping the same site repeatedly (hundreds of pages per hour)
- Session management becomes too complex to handle manually
- Want automatic failover when IPs get blocked

**Cost**: ~$15-25/GB. Reserve for high-value targets where standard proxies fail and volume justifies the cost.

### Proxies vs Managed Scraping Services

We use standard HTTP/HTTPS proxies instead of managed scraping services like ScrapingBee, ScraperAPI, or Decodo. Here's our reasoning:

**Cost at scale:** At 10,000+ jobs/day, managed services would cost ~$1,500/month ($0.005/request average) vs $30/month for 10 standard proxy IPs with unlimited requests.

**Control over the stack:** We built our own [profile warming system](src/warmed_profiles.py) and [browser context management](src/scraper_engine.py#L650-L671) to own the full scraping pipeline. This gives us the ability to debug issues, customize behavior, and understand exactly what's happening at each layer. Managed services handle complexity for you, but when something breaks, you're reliant on their support.

**Direct Playwright integration:** Our [agentic web crawler](../src/submodules/ai-web-crawler) needs low-level control over browser contexts, headers, and fingerprinting. With proxies: `context = await browser.new_context(proxy=proxy_settings)`. With managed services, you route through their API layer, which limits what you can customize.

**No arbitrary limits:** Standard proxies give unlimited requests per month. Managed services impose request caps, timeout limits, and concurrent request limits that would bottleneck our [parallelized job processing pipeline](../src/submodules/job-workflows).

**When managed services make sense:**

- Developer time is more expensive than subscription cost: If building and maintaining a scraping system would take weeks of engineering time, pay for the managed service
- You don't need to own the stack: When scraping is peripheral to your core product (e.g., one-off data gathering, market research), outsourcing makes sense
- Aggressive anti-bot protection: Targets like Cloudflare-protected sites where managed services have already invested in bypass techniques
- Quick prototyping or low volume: <1000 requests/day where per-request pricing is cheaper than building infrastructure

**When you should care about owning the stack:**

- Scraping is core to your product: If data acquisition is central to your business (job aggregators, price comparison sites), you need to understand and control every layer
- High volume/long-term use: At scale (10,000+ requests/day), the cost savings of DIY justify the engineering investment
- Unique requirements: Custom extraction logic, specific timing patterns, or integration with your existing infrastructure that managed services can't accommodate
- Learning/building expertise: If you're building scraping as a competency (like we were), owning the stack teaches you the fundamentals

## Wrapping Up

Proxies are a tool, not a solution. They unlock automation by distributing scraping requests across many IP addresses so no single IP gets flagged, rate-limited, or blocked. But proxies don't make you invisible. Understanding the full stack—from TCP handshakes to TLS fingerprinting to behavioral analysis—helps you debug failures and optimize performance.

Start simple: standard proxies with sticky sessions. Add complexity (residential proxies, advanced selection logic, managed services) only when you hit clear bottlenecks. Most scraping tasks don't need the expensive options.

The foundation we've built in this guide—understanding OSI layers, proxy types, rotation strategies, and detection methods—transfers whether you're using $3/month standard proxies or $1000/month enterprise solutions. The protocols are the same. The only difference is where the IP comes from and who manages the complexity.
