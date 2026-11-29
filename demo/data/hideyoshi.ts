// Copyright 2026 STUDIO Septigram
// 月日は Wikipedia「豊臣秀吉」年表の旧暦を、同じ西暦年の月日として置いている。
// 月だけの期間は、終了月の末日までを区間にする。
// 年齢は年表の数え年で、1537年を1歳とする。1598年の薨去までを歳、翌年以降を没後とする。
import type { Granularity, MarkerStyle, TimelineEvent } from 'vue3-v-timeline'

export interface ChronicleEvent extends TimelineEvent {
  title: string
  era: string
  note?: string
}

export const initialRange = {
  start: '1560-01-01',
  end: '1591-01-01',
} as const

export const fullRange = {
  start: '1535-01-01',
  end: '1616-01-01',
} as const

export const markerStyles: Record<string, MarkerStyle> = {
  battle: { size: 12, lineStyle: 'solid', lineColor: '#b91c1c', fillColor: '#fee2e2' },
  office: { size: 12, lineStyle: 'solid', lineColor: '#1d4ed8', fillColor: '#dbeafe' },
  decree: { size: 12, lineStyle: 'dashed', lineColor: '#7c3aed', fillColor: '#ede9fe' },
  life: { size: 12, lineStyle: 'solid', lineColor: '#047857', fillColor: '#d1fae5' },
  diplomacy: { size: 12, lineStyle: 'dotted', lineColor: '#b45309', fillColor: '#ffedd5' },
  aftermath: { size: 12, lineStyle: 'solid', lineColor: '#334155', fillColor: '#e2e8f0' },
}

export const typeLabels: Record<string, string> = {
  battle: '合戦',
  office: '官位',
  decree: '法令',
  life: '生涯',
  diplomacy: '外交',
  aftermath: '没後',
}

const BIRTH_YEAR = 1537
const DEATH_YEAR = 1598

function ageSuffix(start: string): string {
  const year = Number(start.slice(0, 4))
  if (year > DEATH_YEAR) return `・没後${year - DEATH_YEAR}年`
  return `・${year - BIRTH_YEAR + 1}歳`
}

function event(
  id: string,
  start: string,
  granularity: Granularity,
  type: string,
  title: string,
  era: string,
  end = start,
  note?: string,
): ChronicleEvent {
  const item: ChronicleEvent = { id, start, end, granularity, type, title: `${title}${ageSuffix(start)}`, era }
  if (note) item.note = note
  return item
}

export const events: ChronicleEvent[] = [
  event(
    'birth',
    '1537-02-06',
    'day',
    'life',
    '誕生',
    '天文6年 2月6日',
    '1537-02-06',
    '誕生年は天文5年（1536年）とする説もある',
  ),
  event('oda-service', '1554-01-01', 'year', 'life', '織田信長に仕官', '天文23年ごろ', '1555-12-31'),
  event('marriage', '1561-08-01', 'month', 'life', '浅野長勝の養女（高台院、ねね）と結婚', '永禄4年 8月'),
  event('kannonji', '1568-09-12', 'day', 'battle', '観音寺城の戦い', '永禄11年 9月12日'),
  event('kanegasaki', '1570-04-01', 'month', 'battle', '金ヶ崎の戦い', '元亀元年 4月'),
  event('hashiba', '1572-08-01', 'month', 'office', '羽柴改姓', '元亀3年 8月ごろ'),
  event('odani', '1573-08-08', 'day', 'battle', '小谷城の戦い', '天正元年 8月8日から9月1日', '1573-09-01'),
  event('chikuzen', '1575-07-03', 'day', 'office', '筑前守', '天正3年 7月3日'),
  event('tedori', '1577-09-23', 'day', 'battle', '手取川の戦い', '天正5年 9月23日'),
  event('shigisan', '1577-10-05', 'day', 'battle', '信貴山城の戦い', '天正5年 10月5日から10日', '1577-10-10'),
  event('miki', '1578-03-29', 'day', 'battle', '三木合戦', '天正6年 3月29日から天正8年 1月17日', '1580-01-17'),
  event('kozuki', '1578-04-18', 'day', 'battle', '上月城の戦い', '天正6年 4月18日から7月3日', '1578-07-03'),
  event('takamatsu', '1582-04-01', 'day', 'battle', '備中高松城の戦い', '天正10年 4月から6月4日', '1582-06-04'),
  event('honnoji', '1582-06-02', 'day', 'battle', '本能寺の変', '天正10年 6月2日'),
  event('yamazaki', '1582-06-13', 'day', 'battle', '山崎の戦い', '天正10年 6月13日'),
  event('kiyosu', '1582-06-27', 'day', 'office', '清洲会議', '天正10年 6月27日'),
  event('shizugatake', '1583-04-01', 'month', 'battle', '賤ヶ岳の戦い', '天正11年 4月'),
  event('osaka-castle', '1583-11-01', 'month', 'life', '本拠を大坂城に移転', '天正11年 11月'),
  event('komaki', '1584-03-01', 'month', 'battle', '小牧・長久手の戦い', '天正12年 3月から11月', '1584-11-30'),
  event('shosho', '1584-10-03', 'day', 'office', '従五位下・左近衛権少将', '天正12年 10月3日'),
  event('dainagon', '1584-11-21', 'day', 'office', '従三位・権大納言', '天正12年 11月21日'),
  event('kishu', '1585-03-01', 'month', 'battle', '紀州征伐', '天正13年 3月から4月', '1585-04-30'),
  event('naidaijin', '1585-03-10', 'day', 'office', '正二位・内大臣宣下', '天正13年 3月10日'),
  event('shikoku', '1585-06-01', 'month', 'battle', '四国攻め', '天正13年 6月から8月', '1585-08-31'),
  event('fujiwara', '1585-07-01', 'month', 'office', '近衛前久の猶子となる。藤原改姓', '天正13年 7月'),
  event('kampaku', '1585-07-11', 'day', 'office', '従一位・関白宣下、内大臣如元', '天正13年 7月11日'),
  event('toyama', '1585-08-01', 'month', 'battle', '富山の役', '天正13年 8月'),
  event('sobuji-kyushu', '1585-10-01', 'month', 'decree', '惣無事令実施（九州地方）', '天正13年 10月'),
  event('kyushu', '1586-07-01', 'month', 'battle', '九州征伐', '天正14年 7月から天正15年 4月', '1587-04-30'),
  event('toyotomi', '1586-09-09', 'day', 'office', '賜豊臣氏', '天正14年 9月9日'),
  event('naidaijin-resign', '1586-12-19', 'day', 'office', '内大臣辞職', '天正14年 12月19日'),
  event('daijo-daijin', '1586-12-25', 'day', 'office', '太政大臣兼帯', '天正14年 12月25日'),
  event('letter-korai', '1587-05-09', 'day', 'diplomacy', '書状「かうらい国へ御人」', '天正15年 5月9日'),
  event(
    'letter-koryo',
    '1587-06-01',
    'day',
    'diplomacy',
    '書状「我朝之覚候間高麗国王可参内候旨被仰遣候」',
    '天正15年 6月1日',
  ),
  event('bateren', '1587-06-19', 'day', 'decree', 'バテレン追放令発布', '天正15年 6月19日'),
  event('jurakudai', '1587-09-01', 'month', 'life', '聚楽第へ転居', '天正15年 9月'),
  event('kitano', '1587-10-01', 'month', 'life', '北野大茶湯', '天正15年 10月'),
  event(
    'sobuji-kanto',
    '1587-12-01',
    'month',
    'decree',
    '惣無事令実施（関東・奥羽地方）',
    '天正15年 12月',
    '1587-12-01',
    '1587年または1588年',
  ),
  event('juraku-gyoko-1588', '1588-01-01', 'year', 'office', '聚楽第行幸', '天正16年'),
  event(
    'katanagari',
    '1588-07-08',
    'day',
    'decree',
    '刀狩令発布',
    '天正16年 7月8日',
    '1588-07-08',
    'ほぼ同時に海賊停止令も発布',
  ),
  event('ryukyu-1588', '1588-08-12', 'day', 'diplomacy', '島津氏を介し、琉球へ服属入貢要求', '天正16年 8月12日'),
  event('tsurumatsu', '1589-05-27', 'day', 'life', '鶴松が誕生。鶴松を後継者に指名', '天正17年 5月27日'),
  event('odawara', '1590-02-01', 'month', 'battle', '小田原征伐', '天正18年 2月から7月', '1590-07-31'),
  event('ryukyu-1590', '1590-02-28', 'day', 'diplomacy', '琉球に対し、唐・南蛮も服属予定として入朝要求', '天正18年 2月28日'),
  event('oshu', '1590-07-01', 'month', 'decree', '奥州仕置', '天正18年 7月'),
  event('chosen-1590', '1590-11-01', 'month', 'diplomacy', '朝鮮へ征明を告げ、入朝要求', '天正18年 11月'),
  event(
    'mibun',
    '1591-01-01',
    'year',
    'decree',
    '身分統制令制定。御土居構築と京の街区の再編成着手',
    '天正19年',
  ),
  event('rikyu', '1591-02-28', 'day', 'decree', '千利休に切腹を命ず', '天正19年 2月28日'),
  event(
    'tensho-embassy',
    '1591-03-03',
    'day',
    'diplomacy',
    '天正遣欧少年使節が聚楽第で秀吉に西洋音楽を演奏',
    '天正19年 3月3日',
  ),
  event(
    'india-viceroy',
    '1591-07-25',
    'day',
    'diplomacy',
    'ポルトガル領インド副王に宛てて、イスパニア王の来日を要求',
    '天正19年 7月25日',
  ),
  event(
    'philippines-1591',
    '1591-09-15',
    'day',
    'diplomacy',
    'スペイン領フィリピン諸島（小琉球）に服属要求',
    '天正19年 9月15日',
  ),
  event(
    'ryukyu-1591',
    '1591-10-14',
    'day',
    'diplomacy',
    '島津氏を介し、琉球へ唐入への軍役要求',
    '天正19年 10月14日',
  ),
  event('kampaku-resign', '1591-12-28', 'day', 'office', '関白を辞職し、秀次に譲る。太政大臣如元', '天正19年 12月28日'),
  event('jinpatsu', '1592-01-01', 'year', 'decree', '人掃令制定。聚楽第行幸', '文禄元年'),
  event('bunroku', '1592-04-12', 'day', 'battle', '朝鮮出兵開始（文禄の役）', '文禄元年 4月12日'),
  event(
    'philippines-1592',
    '1592-07-21',
    'day',
    'diplomacy',
    'スペイン領フィリピン諸島（小琉球）に、約を違えた朝鮮を伐ったことを告げ服属要求',
    '文禄元年 7月21日',
  ),
  event('fushimi', '1593-08-01', 'month', 'life', '本拠を伏見城に移す。秀頼が誕生', '文禄2年 8月'),
  event(
    'takasago',
    '1593-11-05',
    'day',
    'diplomacy',
    '高山国に対し、約を違えた朝鮮を伐ち、明も和を求めているとして服属入貢を要求',
    '文禄2年 11月5日',
  ),
  event(
    'hidetsugu',
    '1595-07-01',
    'month',
    'office',
    '秀次の関白・左大臣職を剥奪し、高野山で自刃を命ずる。聚楽第取り壊し',
    '文禄4年 7月',
  ),
  event('san-felipe', '1596-10-01', 'month', 'diplomacy', 'サン＝フェリペ号事件', '慶長元年 10月'),
  event('keicho', '1597-02-01', 'month', 'battle', '再度の朝鮮出兵開始（慶長の役）', '慶長2年 2月'),
  event(
    'philippines-1597',
    '1597-07-27',
    'day',
    'diplomacy',
    'スペイン領フィリピン諸島（小琉球）に、日本は神国でキリスト教を禁止したことを告ぐ',
    '慶長2年 7月27日',
  ),
  event('daigo', '1598-03-15', 'day', 'life', '醍醐の花見', '慶長3年 3月15日'),
  event('death', '1598-08-18', 'day', 'life', '伏見城で薨去', '慶長3年 8月18日'),
  event('toyokuni', '1599-04-17', 'day', 'aftermath', '豊国大明神の神号を与えられる', '慶長4年 4月17日'),
  event('shokai', '1599-04-19', 'day', 'aftermath', '正一位の神階を与えられる', '慶長4年 4月19日'),
  event('sekigahara', '1600-01-01', 'year', 'battle', '関ヶ原の戦い', '慶長5年'),
  event('edo-bakufu', '1603-01-01', 'year', 'aftermath', '徳川家康が征夷大将軍に就任し、江戸幕府を樹立', '慶長8年'),
  event('osaka-summer', '1615-01-01', 'year', 'battle', '大坂夏の陣。豊臣氏が滅ぶ', '慶長20年'),
  event('toyokuni-stripped', '1615-01-01', 'year', 'aftermath', '豊国大明神の神号を剥奪', '元和元年'),
]
