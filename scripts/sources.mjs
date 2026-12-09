/**
 * 展覽資訊自動探勘來源與分類規則設定
 * 僅鎖定「展覽 / 博覽會 / 展會」公告資訊，排除一般醫療新聞或產業評論
 */

export const TARGET_CATEGORIES = ['輔具', '長照', '遠距醫療', '智慧醫療'];

export const RSS_DISCOVERY_FEEDS = [
  {
    id: 'tw-assistive-ltc-expo',
    label: '台灣輔具與長照展覽公告 (Google News RSS)',
    regionHint: '國內',
    defaultCountry: '台灣',
    url: 'https://news.google.com/rss/search?q=(%22%E8%BC%94%E5%85%B7%E5%B1%95%22+OR+%22%E9%95%B7%E7%85%A7%E5%B1%95%22+OR+%22%E7%85%A7%E9%A1%A7%E5%8D%9A%E8%A6%BD%E6%9C%83%22+OR+%22%E9%AB%98%E9%BD%A1%E5%81%A5%E5%BA%B7%E7%94%A2%E6%A5%AD%E5%8D%9A%E8%A6%BD%E6%9C%83%22+OR+%22ATLife%22)+(%E5%B1%95%E8%A6%BD+OR+%E5%8D%9A%E8%A6%BD%E6%9C%83+OR+%E5%B1%95%E6%9C%9F+OR+%E9%96%8B%E5%B1%95)&hl=zh-TW&gl=TW&ceid=TW:zh-Hant'
  },
  {
    id: 'tw-smart-telehealth-expo',
    label: '台灣智慧醫療與遠距醫療展覽 (Google News RSS)',
    regionHint: '國內',
    defaultCountry: '台灣',
    url: 'https://news.google.com/rss/search?q=(%22%E5%8F%B0%E7%81%A3%E9%86%AB%E7%99%82%E7%A7%91%E6%8A%80%E5%B1%95%22+OR+%22%E6%99%BA%E6%85%A7%E9%86%AB%E7%99%82%E5%B1%95%22+OR+%22%E9%81%A0%E8%B7%9D%E9%86%AB%E7%99%82%22+OR+%22Medical+Taiwan%22)+(%E5%B1%95%E8%A6%BD+OR+%E5%8D%9A%E8%A6%BD%E6%9C%83+OR+%E5%8D%97%E6%B8%AF%E5%B1%95%E8%A6%BD%E9%A4%A8+OR+%E4%B8%96%E8%B2%BF)&hl=zh-TW&gl=TW&ceid=TW:zh-Hant'
  },
  {
    id: 'global-assistive-care-expo',
    label: '國際輔具與長照展會公告 (Global RSS)',
    regionHint: '國外',
    defaultCountry: '國際',
    url: 'https://news.google.com/rss/search?q=(%22REHACARE%22+OR+%22assistive+technology%22+OR+%22elderly+care%22+OR+%22home+care%22)+(%22trade+fair%22+OR+%22exhibition%22+OR+%22expo%22)+2027&hl=en-US&gl=US&ceid=US:en'
  },
  {
    id: 'global-telemed-smarthealth-expo',
    label: '國際遠距醫療與智慧醫療展會 (Global RSS)',
    regionHint: '國外',
    defaultCountry: '國際',
    url: 'https://news.google.com/rss/search?q=(%22MEDICA%22+OR+%22HIMSS%22+OR+%22ATA+Nexus%22+OR+%22WHX+Dubai%22+OR+%22telemedicine%22+OR+%22smart+healthcare%22)+(%22exhibition%22+OR+%22expo%22+OR+%22trade+show%22)+2027&hl=en-US&gl=US&ceid=US:en'
  }
];

export const EXHIBITION_POSITIVE_KEYWORDS = [
  '展覽', '博覽會', '大展', '特展', '貿易展', '展會', '展期', '開展', '登場',
  'exhibition', 'expo', 'trade fair', 'trade show', 'conference & exhibition',
  'conference and expo', 'summit & expo', 'world forum'
];

export const NON_EXHIBITION_EXCLUDE_KEYWORDS = [
  '股價', '法說會', '財報', '營收', '漲停', '跌停', '招募', '徵才',
  'stock price', 'quarterly earnings', 'ipo', 'acquisition', 'merger', 'lawsuit'
];

export const CATEGORY_KEYWORDS = {
  '輔具': [
    '輔具', '復健', '輪椅', '義肢', '無障礙', '福祉', '輔助科技', '視覺輔具', '聽覺輔具',
    'assistive', 'rehab', 'rehabilitation', 'mobility aid', 'accessibility', 'rehacare', 'atlife', 'csun', 'atia', 'h.c.r'
  ],
  '長照': [
    '長照', '照顧', '照護', '高齡', '銀髮', '樂齡', '介護', '安養', '失智', '居家照護',
    'long-term care', 'elderly care', 'home care', 'senior care', 'aging', 'care show', 'caresexpo', 'nursing home'
  ],
  '遠距醫療': [
    '遠距', '視訊診療', '遠距照護', '遠距監測', '虛擬照護', '居家醫療',
    'telemedicine', 'telehealth', 'virtual care', 'remote patient monitoring', 'connected health', 'ata nexus'
  ],
  '智慧醫療': [
    '智慧醫療', '智慧醫院', '數位醫療', '數位健康', '精準醫療', '醫療科技', 'ai醫療', '健康資訊',
    'smart health', 'smart healthcare', 'digital health', 'health it', 'medtech', 'medica', 'himss', 'vive', 'hlth', 'medical taiwan'
  ]
};
