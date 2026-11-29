# 開発環境構築手順

## 文書情報

| 項目 | 内容 |
| --- | --- |
| 文書名 | 開発環境構築手順 |
| 対象 | vue3-v-timeline |
| 版 | 0.2 |
| 状態 | 改訂 |

## 変更履歴

| 版 | 日付 | 内容 |
| --- | --- | --- |
| 0.1 | 2026-11-28 | 初版。Node.js 上での依存関係の導入、単体テスト、ビルド、デモの起動手順を定めた。 |
| 0.2 | 2026-11-28 | 導入が peer 解決で止まったときのコマンド、Vitest の Node.js 条件、公開型定義の配置を追記した。 |

## 1. 前提

- Node.js は 22.12 以上の 22 系、または 24 以上。Vitest 5.1.2 は 23 系を engines の対象にしていない
- npm 10 以上

パッケージの版は [package.json](../package.json) に固定する。Vue の検証版は 3.5.46、TypeScript は 7.0.2、dayjs は 1.11.23 である。

## 2. 導入

リポジトリのルートで次を実行する。

```sh
npm install
```

peer dependency の解決で導入が止まったときは、次を使う。

```sh
npm install --legacy-peer-deps
```

## 3. 単体テスト

```sh
npm test
```

テストランナーは Vitest、DOM 環境は happy-dom である。軸の高さ、幅、スロット高さは各テストが値を与える。

## 4. 型検査とビルド

```sh
npm run typecheck
npm run build
```

ビルド成果物は `dist/` に出る。`tsc` は論理モジュールを検査する。公開する型定義は [types/index.d.ts](../types/index.d.ts) で、ビルド時に `dist/index.d.ts` へコピーする。構文は TypeScript 5.0 で読める範囲に限る。

## 5. デモ

```sh
npm run dev
```

ブラウザで表示される開発サーバ上のデモは、結合確認に使う。ホストは方向、表示範囲、タイムゾーン、イベント配列の差し替えだけを行う。
