# 実行ファイルに同梱するもの

- `master-baseline.json`: ROM の master の行ハッシュ (先頭 12 桁だけで、ROM のデータは含まない)。取り込んだ配信用 ZIP の master の差分をステージに割り当てるのに使う。lanai-custom-stages の `web/tools/master-baseline.ts` で作る。
- `lanai-cs.3gx`: カスタムステージ用のゲームの 3GX プラグイン (Update v17408 用)。lanai-custom-stages の `bun run build` で `3ds/out/lanai-cs.3gx` に作る (devkitARM と手元の CIA が要る)。中身は追加したコードと書き換える語だけで、ROM のデータは含まない。サーバのアドレスは含まず、ゲームの「せってい」→「カスタムステージサーバ」で入力する。CTRPluginFramework を含む (無償配布は可、ライセンスは lanai-custom-stages の `3ds/plugin/.deps/ctrpf/.../LICENSE.txt`)。
  - 現在のもの: lanai-custom-stages 4be8f95 のビルド (build b1ede8b3、2026-12-01)。
- `lanai-cs.json`: `lanai-cs.3gx` の版（`buildId`、`sha256`、`source`）。`bun run build` が `3ds/out/` にプラグインと一緒に出力するので、2 つを組で置き換える。配信中は、ゲームの「カスタム」がこの `buildId` を自分の版と比べ、違えば `/api/patch/lanai-cs.3gx` を取ってきて SD の `luma/plugins/0004000000125D00/lanai-cs.3gx` を書き換える（server/patch.ts）。`sha256` がプラグインと合わないときは版を出さないので、ゲームは更新しない。
