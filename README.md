# vue3-v-timeline

縦方向の時間軸にイベントを置く Vue 3 コンポーネントです。組み込み方は [利用者マニュアル](docs/user-manual.md) にあります。

![image](https://github.com/septigram/vue3-v-timeline/blob/main/docs/images/vue3-v-timeline.png?raw=true)

## インストール

```sh
npm install vue3-v-timeline
```

Vue 3.5 以上が必要です。スタイルは次の CSS を読み込みます。

```ts
import { VTimeline } from 'vue3-v-timeline'
import 'vue3-v-timeline/style.css'
```

## 組込み

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { VTimeline, type TimelineEvent } from 'vue3-v-timeline'
import 'vue3-v-timeline/style.css'

const events = ref<TimelineEvent[]>([
  {
    id: 'meeting',
    start: '2026-12-28T10:00:00',
    end: '2026-12-28T11:00:00',
    granularity: 'minute',
    type: 'period',
  },
])
</script>

<template>
  <div style="height: 480px">
    <VTimeline :events="events" direction="older-top">
      <template #default="{ event, formattedStart, formattedEnd }">
        <p>{{ event.id }} {{ formattedStart }} {{ formattedEnd }}</p>
      </template>
    </VTimeline>
  </div>
</template>
```

親要素に高さを与えます。コンポーネントはその高さに合わせて軸を描きます。

タイムゾーンを持たない文字列は、コンポーネントのタイムゾーンにおける壁時計として解釈します。初期タイムゾーンは実行環境のものです。

## プロパティ

| 名前 | 型 | 既定 | 内容 |
| --- | --- | --- | --- |
| `events` | `TimelineEvent[]` | `[]` | 表示するイベント。配列はソートせず、要素も入れ替えません |
| `direction` | `'older-top' \| 'older-bottom'` | `'older-top'` | 上が古いか、下が古いか |
| `markerStyles` | `Record<string, MarkerStyle>` | `{}` | `type` ごとのマーカー寸法、線種、色 |

`TimelineEvent` は `id`、`start`、`end`、`granularity`、`type` を持ちます。`granularity` は `year`、`month`、`day`、`hour`、`minute`、`second` です。開始と終了が同じイベントは点、異なるイベントは期間です。`start` と `end` は `null` にできます。両方 `null` のときは、その粒度で現在時刻が属する 1 単位です。終了だけが `null` で開始が現在より前のときは、その開始から現在の単位の終わりまでです。開始が現在以降のときは、開始が属する 1 単位です。開始だけが `null` で終了が現在より後のときは、現在の単位の始まりからその終了までです。終了が現在以前のときは、終了が属する 1 単位です。単位が変わると引き直します。欠落と空文字は不正です。

不正なイベントは描かず、`invalid` を 1 件ずつ発火します。

## スロット

既定スロットの引数は次のとおりです。

| 名前 | 内容 |
| --- | --- |
| `event` | 入力されたイベント |
| `formattedStart` | 粒度に合わせた開始の表示文字列 |
| `formattedEnd` | 粒度に合わせた終了の表示文字列 |
| `displayIndex` | 重なり群の中で現在表示している番号。1 から始まる |
| `total` | 同じ群に入っている件数 |

開始時刻が軸上で近いイベントは 1 つの群になります。表示されるのは群のうち 1 件で、開始マーカーのクリックで番号が進みます。

マーカーまたはスロットをクリックすると、`click` にそのイベントを渡します。マーカーのクリックは、これまでどおり番号も進めます。渡すのはクリックしたマーカーのイベントであり、進めたあとに表示されるイベントとは限りません。スロットのクリックは、そのとき表示しているイベントを渡し、番号は進めません。

```vue
<VTimeline :events="events" @click="onClick" />
```

```ts
function onClick(event: TimelineEvent): void {
  console.log(event.id)
}
```

## showRange と setTimezone

テンプレート参照から呼び出します。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { VTimeline, type VTimelineExposed } from 'vue3-v-timeline'

const timeline = ref<VTimelineExposed | null>(null)

function jump(): void {
  timeline.value?.showRange('2026-12-01T00:00:00', '2027-02-01T00:00:00')
}

function useUtc(): void {
  timeline.value?.setTimezone('UTC')
}
</script>

<template>
  <VTimeline ref="timeline" :events="[]" />
</template>
```

`showRange` は表示区間を指定します。解釈できない値、存在しない壁時計、終了が開始以前のときは `TimelineError` を投げ、表示中の区間は変えません。

`setTimezone` はラベルを変えます。`null` でない端の絶対時刻は動きません。`null` の端は、新しいタイムゾーンの現在単位で引き直します。未知のタイムゾーンでは `TimelineError` を投げます。

## デモ

リポジトリでは次でデモを起動します。

```sh
npm install
npm run dev
```

![demo](https://github.com/septigram/vue3-v-timeline/raw/main/docs/images/vue3-v-timeline-demo.gif?raw=true)

## ライセンス

Apache License 2.0
