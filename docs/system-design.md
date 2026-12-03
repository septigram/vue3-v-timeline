# 設計書

## 文書情報

| 項目 | 内容 |
| --- | --- |
| 文書名 | 設計書 |
| 対象 | vue3-v-timeline |
| 版 | 1.0 |
| 状態 | 改訂 |

## 変更履歴

| 版 | 日付 | 内容 |
| --- | --- | --- |
| 0.1 | 2026-11-28 | 初版。要件定義書 0.2 に対する構成、公開 API、品質水準を定めた。 |
| 0.2 | 2026-11-28 | 要件定義書 0.3 に合わせ、軸線の幅、年週ラベル、接続線の終点を改めた。 |
| 0.3 | 2026-11-28 | 要件定義書 0.4 に合わせ、年週ラベルを `YYYY-MM-DD` にした。 |
| 0.4 | 2026-11-28 | 要件定義書 0.5 に合わせ、マーカーの形と重なりの横ずれを定めた。 |
| 0.5 | 2026-11-28 | 要件定義書 0.6 に合わせ、接続線をマーカー上端からスロット左上への 1 本にした。 |
| 0.6 | 2026-11-28 | 要件定義書 0.7 に合わせ、スロットを領域の左端から 30px 右へ寄せた。 |
| 0.7 | 2026-11-28 | 要件定義書 0.8 に合わせ、スロットの Y が開始時刻の前後を逆転しないようにした。 |
| 0.8 | 2026-11-29 | 要件定義書 0.9 に合わせ、目盛単位に 3 時間と 3 カ月を加えた。 |
| 0.9 | 2026-11-29 | 要件定義書 0.10 に合わせ、目盛のセレクトを右上の範囲ボタンに置き換えた。 |
| 0.10 | 2026-11-29 | 要件定義書 0.11 に合わせ、「ー」を `Math.sqrt(2)` 倍、「＋」を `1 / Math.sqrt(2)` 倍にした。 |
| 0.11 | 2026-12-02 | 要件定義書 0.12 に合わせ、イベントの角丸矩形と、接続線の終点を 1 行下へ定めた。 |
| 0.12 | 2026-12-02 | 要件定義書 0.13 に合わせ、件数表示を時間軸の左へ移し、白で塗ると定めた。 |
| 0.13 | 2026-12-02 | 要件定義書 0.14 に合わせ、イベントのクリックで入力要素を渡すと定めた。 |
| 0.14 | 2026-12-02 | 要件定義書 0.15 に合わせ、マーカーの順位を直接の重なりにし、時間窓は期間の交差で候補にすると定めた。 |
| 1.0 | 2026-12-02 | リリースに合わせ、版を 1.0 とした。入力は要件定義書 1.0 である。 |

## 1. 目的と入力

[要件定義書](system-requirements.md) 1.0 を実装できる形にする。本書が構成と公開 API の正である。要件の文言と衝突するときは要件定義書を優先し、本書を改訂する。

データベースは持たない。`docs/schema.md` は作らない。公開 API は本書「7. 公開 API」の節とし、独立した API ファイルは作らない。外部プロトコルを持たない単一コンポーネントであるためである。

テストの項目と合格基準は [テスト計画書](test-plan.md) に置く。進捗は [進捗報告書](development-progress.md) に置く。

## 2. 成果物

設計工程の成果物は次のとおりである。

| 成果物 | ファイル |
| --- | --- |
| 設計書 | [system-design.md](system-design.md) |
| テスト計画書 | [test-plan.md](test-plan.md) |
| 公開 API | 本書「7. 公開 API」 |
| 進捗報告書 | [development-progress.md](development-progress.md) |

実装工程で置くソースの形は「4. ソース構成」に定める。本書の作成時点ではソースを置かない。

## 3. 構成

論理は Vue に依存しない TypeScript モジュールに置く。`VTimeline.vue` は入出力、寸法の観測、DOM の配置だけを行う。TypeScript 7.0.2 で検査できる範囲を論理モジュールに寄せ、公開する型定義は TypeScript 5.0 が読める構文に限る。

```mermaid
flowchart TB
  view[VTimeline.vue]
  parse[time/parse.ts]
  format[time/format.ts]
  scale[time/scale.ts]
  axis[layout/axis.ts]
  cluster[layout/cluster.ts]
  gesture[interaction/panZoom.ts]
  view --> parse
  view --> format
  view --> scale
  view --> axis
  view --> cluster
  view --> gesture
```

処理の順は次のとおりである。

1. `events` を絶対時刻へ解釈し、不正な要素を除外する。
2. 表示範囲と軸の高さを目盛単位の選択へ渡す。
3. 時間窓で候補を絞る。
4. 開始時刻の軸 Y で折りたたみ群を作り、スロット高さを測って配置する。
5. 表示領域と交差するマーカーとスロットだけを DOM に出す。

## 4. ソース構成

実装時の配置は次のとおりとする。

| パス | 役割 |
| --- | --- |
| `package.json` | パッケージ名 `vue3-v-timeline`、ライセンス `Apache-2.0`、`vue` の peerDependencies `^3.5.0`、`dayjs` 1.11.23 |
| `LICENSE` | Apache License 2.0 の標準条文。先頭行は `Copyright 2026 STUDIO Septigram` |
| `src/index.ts` | `VTimeline` と公開型のエクスポート |
| `src/types.ts` | 公開型 |
| `src/VTimeline.vue` | コンポーネント |
| `src/time/parse.ts` | 日時解釈と EC-07 の判定 |
| `src/time/format.ts` | 粒度と軸目盛の書式 |
| `src/time/scale.ts` | 目盛単位の選択、間引き、単位を指定した範囲 |
| `src/layout/axis.ts` | 絶対時刻と軸 Y の対応 |
| `src/layout/cluster.ts` | 折りたたみ群、配置、表示インデックス |
| `src/layout/marker.ts` | マーカーの形と、重なり順の横ずれ |
| `src/interaction/panZoom.ts` | 平行移動と範囲変更の計算 |
| `src/style/markerStyle.ts` | マーカー様式の解決 |
| `demo/` | 結合テストと手動確認用のホスト |
| `tests/unit/` | 単体テスト |

`src/`、`demo/`、`tests/` の各ソースファイルの先頭コメントは `Copyright 2026 STUDIO Septigram` とする。

開発依存の Vue は 3.5.46、TypeScript は 7.0.2 とする。ビルドは Vite のライブラリモード、単体テストは Vitest と `@vue/test-utils` とする。Vite と Vitest の版は、この Vue と TypeScript でビルドとテストが通る安定版を実装時に `package.json` へ固定する。

`.gitignore` には `internals/`、`.env`、`.cursor/`、`venv/`、`lenv/`、`wenv/`、`node_modules/`、`dist/` を含める。

## 5. 時刻

内部表現は UTC のエポックミリ秒である。dayjs のプラグインは `utc`、`timezone`、`isoWeek` だけを使う。

### 5.1 解釈

数値は有限のエポックミリ秒とする。`Date` は `getTime()` が有限のとき、その値とする。文字列が `Z` または数値オフセットを含むときは絶対時刻として解釈する。これらが EC-07 の外なら理由 `range`、解釈できなければ理由 `parse` とする。

ゾーンを含まない文字列は、年、月、日、時、分、秒、ミリ秒の壁時計部品に分解する。省略した時刻部品は 0 とする。`dayjs.tz` で得た種時刻から、-120 分、-90 分、-60 分、-30 分、0 分、30 分、60 分、90 分、120 分ずらした瞬間のうち、そのタイムゾーンで同じ壁時計部品に戻るものを候補とする。候補が無ければ理由 `gap` とする。複数あれば最小のエポックミリ秒を採用する。この規則により、`America/New_York` の `2026-03-08 02:30` は不正、`2026-11-01 01:30` は `2026-11-01T05:30:00.000Z` になる。

フィールド検査の優先順は `id`、`granularity`、`type`、日時の `parse`、`gap`、`range`、`order`、`duplicate-id` とする。1 イベントにつき `invalid` は 1 回である。`id` の重複は、配列の先に出たイベントを残し、後のイベントを除外する。終了が開始より前のときは入れ替えない。

### 5.2 再解釈

再解釈のきっかけは、`events` の配列参照が変わったときと、要素の `id`、`start`、`end`、`granularity`、`type` が変わったときである。`setTimezone` では既に得たエポックミリ秒を動かさない。ゾーンを含まない同じ文字列でも、配列の差し替えまたはそのフィールドの再設定があれば、その時点のタイムゾーンで解釈し直す。

### 5.3 書式

イベントの書式は、絶対時刻をコンポーネントのタイムゾーンへ移し、粒度の単位で `startOf` してから要件定義書 FR-13 の書式にする。マーカーの位置は `startOf` 前の絶対時刻である。軸目盛は FR-14 の書式にする。年週は、その境界の週の月曜を `YYYY-MM-DD` にする。3 時間は `MM-DD HH:00`、3 カ月は `YYYY-MM` である。秒と分の目盛は、直前の目盛と暦日が変わるときだけ月日を前置する。

## 6. 表示範囲と目盛

表示範囲は `startMs < endMs` の両端を含む区間である。軸領域の高さを H とする。H が 0 の間は目盛単位を決めず、目盛もイベントも描かない。

`older-top` では上端が `startMs`、下端が `endMs` である。`older-bottom` では下端が `startMs`、上端が `endMs` である。対応は線形とする。

目盛単位の識別子は次のとおりとする。単位を指定して範囲を作るときの順もこれである。

| 識別子 | 表示 | 境界 |
| --- | --- | --- |
| `century` | 100年 | 西暦が 100×m で割り切れる年の 1 月 1 日 0 時。通常 m は 1 |
| `decade` | 10年 | 西暦が 10 で割り切れる年の 1 月 1 日 0 時 |
| `year` | 1年 | 年の開始 |
| `month3` | 3カ月 | 1 月、4 月、7 月、10 月の開始 |
| `month` | 年月 | 月の開始 |
| `week` | 年週 | 月曜 0 時 |
| `day` | 年月日 | 日の開始 |
| `hour3` | 3時間 | 時が 3 で割り切れる時の開始 |
| `hour` | 時 | 時の開始 |
| `minute` | 分 | 分の開始 |
| `second` | 秒 | 秒の開始 |

`N = max(1, floor(H / 48))` とする。細かい順に `second`、`minute`、`hour`、`hour3`、`day`、`week`、`month`、`month3`、`year`、`decade`、`century` と見て、表示範囲内の境界数が N 以下になる最初の単位を選ぶ。数え上げは範囲の先頭から行い、N を超えた時点でその単位を棄てる。`century` でも超えるときは、m を 1、2、5、10、20、50、100 という、1、2、5 に 10 の累乗を掛けた列で増やし、最初に収まる m を使う。識別子は `century` のままである。

単位を指定して範囲を作るときの中心は、軸 Y が H / 2 の絶対時刻である。`k = max(2, floor(H / 64))` とし、過去へ `ceil((k - 1) / 2)` 単位、未来へ `k` からその数を引いた単位だけ、暦演算で中心を動かす。得られた範囲のその単位の境界数が k と違うときは、中心を範囲内に保ったまま未来側を 1 単位ずつ伸ばし、なお違うときは過去側を縮めて k に合わせる。その後に単位選択をやり直す。H が 192 以上のとき、やり直した後の単位は指定した単位と一致させる。満たせない実装は欠陥とする。H が 192 未満のときは、より粗い単位になってよい。

初期表示は、H が初めて正になり、かつ `showRange` が一度も成功していないときだけ行う。中心はその時点の現在時刻、単位は `day` とし、単位を指定した範囲と同じ手順で範囲を作る。この範囲を、`showRange` が成功するまで初期表示範囲として覚える。`showRange` が成功したときは、その両端を初期表示範囲に置き換える。`showRange` が成功した後のリサイズでは、絶対時刻の範囲を保ち、単位選択だけをやり直す。

右上の範囲ボタンは、クラス `v-timeline__range` の中に 3 個置く。左から「ー」「▢」「＋」で、それぞれ表示範囲の長さを `Math.sqrt(2)` 倍、初期表示範囲への復帰、長さを `1 / Math.sqrt(2)` 倍にする。長さを変えるときの固定点は軸 Y が H / 2 の絶対時刻である。操作後に単位選択をやり直す。セレクトは置かない。

平行移動と拡大縮小の結果が EC-07 をはみ出すときは、はみ出した端を EC-07 の端に固定し、もう一端を同じ長さだけ追従させる。全体が EC-07 より長いときは両端を EC-07 に固定する。移動後も `startMs < endMs` を保ち、最短の長さは 1 ミリ秒とする。

`deltaY` が正の平行移動量は `(deltaY / H) × (endMs - startMs)` である。`older-top` では両端を未来へ動かす。`older-bottom` では両端を過去へ動かす。指が下へ D ピクセル動いたスワイプは `deltaY = -D` と同じである。

拡大縮小の倍率は、Ctrl+ホイールでは `1.1 ^ (deltaY / 100)`、ピンチでは開始時の指間距離を D0、現在を D として `D0 / D` とする。固定する絶対時刻は、ホイールではポインタの軸 Y、ピンチでは 2 本の指の中点の軸 Y に対応する時刻である。倍率適用後もその時刻が同じ Y に残るように両端を決める。

操作の割り当ては次のとおりとする。

| 入力 | 動作 |
| --- | --- |
| 修飾なしホイール | 平行移動 |
| Ctrl+ホイール、および Ctrl+ホイールとして届くトラックパッドのピンチ | 範囲の連続変更 |
| `pointerType` が `touch` の 1 本指 | 縦スワイプ |
| タッチ点が 2 以上 | ピンチ。この間はスワイプしない |
| マウスのドラッグ | 何もしない |

コンポーネント上のホイールと、1 本指または 2 本指のタッチ移動では `preventDefault` する。根要素の `touch-action` は `none` とする。キーボードによるパン、ズーム、折りたたみ切替のハンドラは置かない。

## 7. 公開 API

### 7.1 型

```ts
export type TimeInput = number | Date | string

export type Granularity =
  | 'year'
  | 'month'
  | 'day'
  | 'hour'
  | 'minute'
  | 'second'

export type Direction = 'older-top' | 'older-bottom'

export type LineStyle = 'solid' | 'dashed' | 'dotted'

export type ScaleUnit =
  | 'century'
  | 'decade'
  | 'year'
  | 'month3'
  | 'month'
  | 'week'
  | 'day'
  | 'hour3'
  | 'hour'
  | 'minute'
  | 'second'

export interface TimelineEvent {
  id: string
  start: TimeInput
  end: TimeInput
  granularity: Granularity
  type: string
}

export interface MarkerStyle {
  size?: number
  lineStyle?: LineStyle
  lineColor?: string
  fillColor?: string
}

export interface TimelineSlotProps {
  event: TimelineEvent
  formattedStart: string
  formattedEnd: string
  displayIndex: number
  total: number
}

export type InvalidReason =
  | 'id'
  | 'granularity'
  | 'type'
  | 'parse'
  | 'gap'
  | 'range'
  | 'order'
  | 'duplicate-id'

export interface TimelineInvalid {
  index: number
  id: string | undefined
  reason: InvalidReason
}

export interface VTimelineExposed {
  showRange(start: TimeInput, end: TimeInput): void
  setTimezone(timeZone: string): void
}
```

`index` は、渡された配列上の位置である。

### 7.2 プロパティ

| 名前 | 型 | 初期値 |
| --- | --- | --- |
| `events` | `TimelineEvent[]` | `[]` |
| `direction` | `Direction` | `'older-top'` |
| `markerStyles` | `Record<string, MarkerStyle>` | `{}` |

コンポーネントは `events` をソートせず、要素を削除して親へ返さず、フィールドを書き換えない。

### 7.3 スロット

既定スロット 1 つを、スコープ付きで使う。名前付きスロットは提供しない。引数は `TimelineSlotProps` である。呼び出すのは、各折りたたみ群で表示インデックスが指すイベントだけである。`displayIndex` は 1 から始まる。

### 7.4 イベント

`invalid` のペイロードは `TimelineInvalid` である。描画から除外したイベントごとに、解釈のたびに 1 回出す。

`click` のペイロードは、入力配列にある `TimelineEvent` そのものである。マーカーのヒットをクリックしたときは、そのマーカーのイベントを出す。そのあと FR-32 の循環を行う。表示中のスロットをクリックしたときは、そのスロットのイベントを出し、表示インデックスは変えない。軸、目盛、範囲ボタンでは出さない。

### 7.5 メソッド

`defineExpose` で `VTimelineExposed` を出す。

`showRange` は「5.1 解釈」と同じ規則で両端を絶対時刻にする。次のときは `TimelineError` を投げ、表示範囲、目盛、タイムゾーンを変えない。解釈できない。存在しない壁時計時刻である。EC-07 の外である。両端が等しい。終了が開始より前である。成功したときは範囲を置き換え、目盛選択をやり直す。

`setTimezone` は、`Intl.DateTimeFormat` がその名前を受け付けるときだけ設定する。受け付けないときは `TimelineError` を投げ、タイムゾーンも表示範囲も変えない。成功したときは書式と目盛の境界を新しいタイムゾーンで計算し直す。既に解釈した絶対時刻と表示範囲の絶対時刻は動かさない。保存する名前は、`Intl` が返す正規名とする。

```ts
export type TimelineErrorCode =
  | 'parse'
  | 'gap'
  | 'range'
  | 'empty'
  | 'order'
  | 'timezone'

export class TimelineError extends Error {
  readonly code: TimelineErrorCode
}
```

両端が等しいときの `code` は `empty` とする。

### 7.6 マーカー様式

`markerStyles` のキーは `type` である。未指定の種類、または次を外れるフィールドは、そのフィールドだけ既定値にする。

| フィールド | 受け付ける値 | 既定 |
| --- | --- | --- |
| `size` | 4 以上 48 以下の有限数 | 12 |
| `lineStyle` | `solid`、`dashed`、`dotted` | `solid` |
| `lineColor` | CSS カラーとして妥当な文字列 | `#334155` |
| `fillColor` | CSS カラーとして妥当な文字列 | `#ffffff` |

開始と終了は同じ解決結果を使う。マーカーの線幅は 1px、接続線の線幅は 1px とする。ヒット領域はマーカーと同じ形で、半径は `max(size, 24) / 2` px とする。

## 8. 描画

根要素のクラスは `v-timeline` とする。高さは親の 100% とし、横スクロールは出さない。

幅が 600px 未満のとき、スケール列は 56px とする。幅が 600px 以上のとき、左列は 72px とし、右をスロット領域とする。範囲ボタンは幅にかかわらず根の右上に絶対配置し、軸領域の高さから引かない。ボタンは直径 32px の円で、間隔は 6px、上と右の余白は 8px とする。

軸は SVG とする。時間軸の縦線の幅は 4px とする。クラスは次のとおりとする。

| クラス | 要素 |
| --- | --- |
| `v-timeline__marker` | 上半円、直径幅の矩形、下半円からなる 1 つの形。`data-event-id` と `data-role="start"` を付ける |
| `v-timeline__hit` | ヒット用の透明な同じ形 |
| `v-timeline__index` | 件数 2 以上の群の文字。時間軸の左、選択中イベントの上端と同じ Y |
| `v-timeline__index-bg` | 件数文字の背後を塗る白い矩形 |
| `v-timeline__link` | 選択中イベントの上端中心から、スロット左辺の上端より 1 行下へ引く線 |

マーカー本体とは別に、上端と下端だけを結ぶ線は描かない。件数文字は時間軸の中心から 8px 左を右端とし、その左へ置く。文字の大きさは 10px で、1 文字を 7px、左右の余白を 3px、上下の余白を 2px として白い矩形で塗る。文字色は解決後の `lineColor` とする。件数文字はマーカーより後に描き、マーカーにも年月日のラベルにも隠れない。

各マーカーの順位は、そのマーカーの縦範囲と重なるマーカーだけを、開始時刻、同一時刻では入力順に数えた位置である。縦範囲が直接重ならないマーカーは、別のマーカーを介してつながっていても順位に含めない。1 件目は時間軸上に置く。n 件目は半径の 1/n だけ右へずらす。n が半径のピクセル数を超えるものは描かない。選択中のイベントはこの上限を超えても描く。描画順は順位の昇順とし、後ろの順位が手前に重なる。画面の外へ出る上端と下端は、描画時だけ半径より 2px 外まで寄せ、半円を表示領域の外に残す。

スロットのクラスは `v-timeline__slot` と `v-timeline__event` とする。スロット領域の左端から 30px 右に置き、幅はその分だけ狭くする。高さ測定もその幅で行い、測定要素にも `v-timeline__event` を付ける。枠は角丸矩形で、線は 1px の `#94a3b8`、角丸は 8px、背景は `#fff`、上下のパディングは 4px、左右は 8px、行の高さは 16px である。接続線の終点 X は、ずらしたあとの左辺である。終点 Y はスロット上端に 21px を足した位置で、内訳は枠線 1px、上パディング 4px、1 行 16px である。希望上端は開始時刻の軸 Y である。

時間窓は、表示範囲を前後へ同じ長さだけ広げた区間である。期間がその窓と交わる有効イベントを候補にする。開始と終了の両方が窓の外でも、期間が窓を横切るものは候補にする。群の決定と全件数は候補全体で行う。DOM に出すのは、マーカーまたはスロットの矩形が根要素の表示領域と交差するものだけである。

折りたたみの手順は次のとおりとする。

1. 候補を、開始時刻の昇順、同一時刻なら入力配列の順に並べる。
2. 開始時刻の軸 Y の差が 48px 未満である関係の推移閉包を初期群にする。終了時刻は使わない。
3. 各群の表示対象スロットを、スロット領域より 30px 狭い幅で一度描画して高さを測る。
4. 群を開始時刻順に置く。置く上端は、軸領域内で、既に置いたスロットと 8px 以上離れ、希望上端との差が最小の位置である。差が同じときは希望より下を採る。開始が後の群は、前の群より時間の過去側へ置かない。上が古いときは後の群を前の群の下端から 8px 以上下に置き、下が古いときは後の群を前の群の上端から 8px 以上上に置く。スロット高さが軸領域より大きいときは上端を 0 とし、下方向のはみ出しを許容する。
5. 置ける位置が無い群は、直前の群へ併合する。直前が無ければ直後の群へ併合する。併合のたびに高さ測定からやり直す。群の数は併合で減るため、やり直しは初期群の数を超えない。
6. 群の識別子は、メンバー `id` を開始順に連結した文字列とする。同じ識別子のインデックスは維持する。識別子が変わった群は、更新前の群のうちメンバー積集合が最大のものから番号を引き継ぐ。積が空なら 1 とする。番号が全件数を超えるときは 1 に戻す。この番号は `id` へ固定しない。
7. 件数 2 以上の開始ヒットをクリックするたびに、番号を 1 から全件数まで循環させる。

同一時刻の 10,000 件は 1 群になり、描くマーカーは半径のピクセル数以下、スロットは 1 つである。

## 9. 品質水準

| 水準 | 内容 | 検証 |
| --- | --- | --- |
| 機能 | FR-01 から FR-41、および EX-01、EX-02、EX-04、EX-07 を満たす | [テスト計画書](test-plan.md) の対応する項目 |
| 性能 | NFR-02 と NFR-03 の DOM 件数 | UT-DOM-01、UT-DOM-02 |
| 互換 | EC-06 のブラウザ | IT-09 の手動確認。自動テストの実行環境は Chromium 系 1 つとする |
| ライセンス | EC-02 と EC-08 | 実装時の `LICENSE` とソース先頭コメントの確認 |
| 型 | EC-04 | `tsc` 7.0.2 が論理モジュールを通し、公開 `.d.ts` が TypeScript 5.0 の構文だけを含む |

自動テストは Safari、Firefox、Edge の最新版と直前版を実行しない。IT-09 を記録しないまま互換の合格にはしない。

## 10. 要件対応

| 要件 | 構成 | 公開 API または規則 | テスト |
| --- | --- | --- | --- |
| FR-01 | `src/index.ts`、Vite ライブラリモード | `VTimeline` のエクスポート | IT-01 |
| FR-02 | `VTimeline.vue` | 左の軸、右のスロット | UT-DOM-06 |
| FR-03 | `layout/axis.ts` | `direction` | UT-AXIS-01 |
| FR-04 | `types.ts` | `TimelineEvent` | UT-TIME-06 |
| FR-05 | `time/parse.ts` | `TimeInput` | UT-TIME-01 |
| FR-06 | `time/parse.ts` | 点と期間の区別 | UT-TIME-06 |
| FR-07 | `time/parse.ts`、`VTimeline.vue` | `invalid` | UT-TIME-06、UT-DOM-04 |
| FR-08 | `time/parse.ts` | 理由 `gap` | UT-TIME-02 |
| FR-09 | `time/parse.ts` | 先の絶対時刻 | UT-TIME-02 |
| FR-10 | `VTimeline.vue` の再解釈条件 | `setTimezone` はミリ秒を保持 | UT-TIME-03 |
| FR-11 | `VTimeline.vue` | マウント時の `Intl` | UT-DOM-05 |
| FR-12 | `time/format.ts` | `setTimezone` | UT-TIME-03 |
| FR-13 | `time/format.ts` | `TimelineSlotProps` の書式済み文字列 | UT-TIME-04 |
| FR-14 | `time/format.ts`、`time/scale.ts` | 軸ラベル | UT-SCALE-03 |
| FR-15 | `time/scale.ts` | 範囲から目盛単位を選ぶ | UT-SCALE-01 |
| FR-16 | `VTimeline.vue` | `v-timeline__range` | UT-DOM-11 |
| FR-17 | `VTimeline.vue` | H が正になるまで待機 | UT-SCALE-02 |
| FR-18 | `interaction/panZoom.ts` | ホイール | UT-AXIS-02、UT-DOM-07 |
| FR-19 | `VTimeline.vue` | 1 本指 | UT-DOM-07 |
| FR-20 | `interaction/panZoom.ts` | Ctrl+ホイール | UT-AXIS-03、UT-DOM-07 |
| FR-21 | `VTimeline.vue` | ピンチ | UT-DOM-07 |
| FR-22 | `VTimeline.vue` | `preventDefault` と `touch-action` | UT-DOM-07 |
| FR-23 | `VTimeline.vue` | Ctrl+ホイールと同じ経路 | UT-DOM-07 |
| FR-24 | `layout/marker.ts`、`VTimeline.vue` | 上半円、矩形、下半円と横ずれ | UT-DOM-03 |
| FR-25 | `style/markerStyle.ts` | `markerStyles` | UT-STYLE-01 |
| FR-26 | `VTimeline.vue` | `v-timeline__hit` | UT-STYLE-01 |
| FR-27 | `VTimeline.vue` | 既定スロット | UT-DOM-03 |
| FR-28 | `VTimeline.vue` | `v-timeline__link` | UT-DOM-09 |
| FR-29 | `layout/cluster.ts` | 8px と軸領域 | UT-CLUSTER-01 |
| FR-30 | `layout/cluster.ts` | 48px と併合 | UT-CLUSTER-01 |
| FR-31 | `VTimeline.vue` | `v-timeline__index` | UT-DOM-03 |
| FR-32 | `layout/cluster.ts` | 番号の維持と循環 | UT-CLUSTER-02 |
| FR-33 | `time/scale.ts` の範囲と `VTimeline.vue` | 前後 1 倍の時間窓 | UT-VIRT-01 |
| FR-34 | `VTimeline.vue` | DOM の交差判定 | UT-VIRT-01、UT-DOM-02 |
| FR-35 | `layout/marker.ts` | 同一時刻でも半径を超える順位は描かない | UT-DOM-01 |
| FR-36 | `VTimeline.vue` | `showRange` | UT-DOM-05 |
| FR-37 | `VTimeline.vue` | `setTimezone` | UT-DOM-05 |
| FR-38 | `VTimeline.vue` | プロパティの監視。配列は書き換えない | UT-DOM-10 |
| FR-39 | `VTimeline.vue` | 幅 320px、横スクロールなし | UT-DOM-06 |
| FR-40 | `VTimeline.vue` | 56px と 72px | UT-DOM-06 |
| FR-41 | `VTimeline.vue` | 高さ 100%。192px 未満は間隔を保証しない | UT-SCALE-02 |
| FR-42 | `VTimeline.vue` | `click` | UT-DOM-12 |
| NFR-01 | 論理モジュールと dayjs | 本書「4. ソース構成」 | ビルドと UT 一式 |
| NFR-02 | 時間窓と DOM 絞り込み | なし | UT-DOM-02 |
| NFR-03 | 折りたたみ | なし | UT-DOM-01 |
| NFR-04 | なし | なし | IT-09 |
| EC-01 から EC-08 | `package.json`、`LICENSE`、ソースコメント | 公開型の構文制約 | IT-10 |
| EX-01 | キーハンドラを置かない | なし | UT-DOM-08 |
| EX-02 | 両端だけを結ぶ線を描かない | なし | UT-DOM-09 |
| EX-04 | ソート UI を置かない | `events` を書き換えない | UT-DOM-10 |
| EX-05 | 公開手順を作らない | なし | 対象外 |
| EX-06 | サーバを作らない | なし | 対象外 |
| EX-07 | `century` の m だけを増やす | 100 年より大きい目盛単位を設けない | UT-SCALE-01 |
