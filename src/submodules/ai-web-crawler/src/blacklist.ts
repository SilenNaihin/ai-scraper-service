/**
 * Represents a section of the crawler's hard-to-crawl domain blacklist.
 * Each section groups related domains (e.g., "Social Media", "Messaging Platforms")
 * under a logical category for clarity and easier maintenance.
 */
export interface BlacklistConfigSection {
  /** 
   * The logical name of this group, used for organization and logging.
   * Example: "Major Social Media Platforms"
   */
  category: string;

  /**
   * A list of domains (without protocol or subdomain wildcards)
   * that should be skipped or deprioritized by the crawler.
   * Example: ["linkedin.com", "facebook.com", "instagram.com"]
   */
  domain_list: string[];
}


const BLACKLIST_CONFIG: BlacklistConfigSection[] = [
  {
    "category": "Professional and Business Networks",
    "domain_list": [
      "linkedin.com",
      "lnkd.in",
      "glassdoor.com",
      "indeed.com",
      "angel.co",
      "wellfound.com"
    ]
  },
  {
    "category": "Major Social Media Platforms",
    "domain_list": [
      "facebook.com",
      "fb.com",
      "instagram.com",
      "threads.net",
      "twitter.com",
      "x.com",
      "t.co",
      "tiktok.com",
      "pinterest.com",
      "snapchat.com",
      "reddit.com",
      "tumblr.com",
      "bluesky.app",
      "mastodon.social"
    ]
  },
  {
    "category": "Messaging and Chat Platforms",
    "domain_list": [
      "discord.com",
      "discord.gg",
      "slack.com",
      "telegram.me",
      "t.me",
      "whatsapp.com",
      "wa.me",
      "signal.me",
      "messenger.com",
      "m.me",
      "wechat.com",
      "weixin.qq.com",
      "line.me",
      "kakao.com"
    ]
  },
  {
    "category": "Video, Audio, and Streaming Platforms",
    "domain_list": [
      "youtube.com",
      "youtu.be",
      "vimeo.com",
      "twitch.tv",
      "soundcloud.com",
      "bandcamp.com",
      "spotify.com"
    ]
  },
  {
    "category": "Community and Forum Sites",
    "domain_list": [
      "quora.com",
      "producthunt.com",
      "indiehackers.com",
      "news.ycombinator.com",
      "stackoverflow.com",
      "stackexchange.com",
      "dev.to",
      "hashnode.com"
    ]
  },
  {
    "category": "Review and Reputation Sites",
    "domain_list": [
      "yelp.com",
      "tripadvisor.com",
      "trustpilot.com",
      "g2.com",
      "capterra.com",
      "angi.com",
      "homeadvisor.com",
      "houzz.com"
    ]
  },
  {
    "category": "Developer and Creative Portfolios",
    "domain_list": [
      "github.com",
      "gitlab.com",
      "bitbucket.org",
      "behance.net",
      "dribbble.com",
      "notion.site",
      "notion.so",
      "medium.com",
      "substack.com"
    ]
  },
  {
    "category": "Link Aggregators and Bio Pages",
    "domain_list": [
      "linktr.ee",
      "beacons.ai",
      "campsite.bio",
      "tap.bio",
      "lnk.bio",
      "withkoji.com",
      "hoo.be",
      "msha.ke",
      "flow.page",
      "bio.site",
      "hypage.com",
      "solo.to",
      "linkin.bio",
      "plinkhq.com"
    ]
  },
  {
    "category": "Link Shorteners and Redirectors",
    "domain_list": [
      "bit.ly",
      "goo.gl",
      "tinyurl.com",
      "rebrand.ly",
      "buff.ly",
      "ow.ly",
      "is.gd",
      "rb.gy",
      "t.co"
    ]
  },
  {
    "category": "App Stores and Platforms",
    "domain_list": [
      "apps.apple.com",
      "play.google.com",
      "appgallery.huawei.com",
      "microsoft.com",
      "amazon.com/appstore"
    ]
  },
  {
    "category": "Region-Specific Social Networks",
    "domain_list": [
      "weibo.com",
      "xiaohongshu.com",
      "douyin.com",
      "bilibili.com",
      "tieba.baidu.com",
      "qq.com",
      "vk.com",
      "ok.ru",
      "naver.com",
      "daum.net"
    ]
  },
  {
    "category": "Private or Semi-Private Platforms",
    "domain_list": [
      "patreon.com",
      "onlyfans.com",
      "fansly.com",
      "subscribestar.com",
      "gumroad.com",
      "buymeacoffee.com",
      "ko-fi.com"
    ]
  },
  {
    "category": "Miscellaneous or Hybrid Ecosystems",
    "domain_list": [
      "clubhouse.com",
      "flickr.com",
      "medium.com",
      "substack.com",
      "tumblr.com",
      "kick.com"
    ]
  }
]

export const ALL_BLACKLISTED_DOMAINS: Set<string> = new Set(BLACKLIST_CONFIG.flatMap((section) => [
  ...section.domain_list,
  ...section.domain_list.map((domain) => `www.${domain}`)
]));