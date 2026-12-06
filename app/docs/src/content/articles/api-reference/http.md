`@effront/core/http` は、型付きエラーと外部サービスの要件を保持するネイティブ Effect HTTP ハンドラーを公開します。

## HTTP の接続 API {#fetch}

| API                                               | 戻り値                                                  | ホストが提供するサービス                                                                  |
| ------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `toHttpEffect(application)`                       | ネイティブ HTTP Effect                                  | 現在のリクエスト、Scope、アプリケーションの外部要件                                       |
| `makeHttpEffect(application)`                     | ネイティブ HTTP Effect を構築する Effect                | 構築時の外部サービスと、実行時のリクエスト、Scope                                         |
| [`createFetchHandler(application)`](./workers.md) | `(request, env, executionContext) => Promise<Response>` | Fetch Context。アプリケーション Layer の要件は `HttpRouter` と `HttpServerRequest` のみ。 |

既存のネイティブホスト連携には [Node.js / Bun](./server.md) と [Alchemy](./alchemy.md) があります。
レンダリングと HTTP ハンドラーは、ホストの専用 RSC エントリーで実行してください。
通常の Node でハンドラーをインポートするだけでは、RSC ランタイムは提供されません。

## toHttpEffect {#handler}

```typescript
import { toHttpEffect } from "@effront/core/http";
import application from "./entry.effront";

export const handler = toHttpEffect(application);
```

入力は `ApplicationDefinition<Services, ApplicationError, Requirements>` です。
戻り値は、`@effront/core/http` が公開する `HttpApplicationEffect<ApplicationError, Requirements>` です。
Effect の作成だけでは実行やリスナーの起動は行いません。

| チャネル | 契約                                                                                                |
| -------- | --------------------------------------------------------------------------------------------------- |
| 成功     | `HttpServerResponse.HttpServerResponse`                                                             |
| エラー   | アプリケーションと HTTP ルートのエラー、描画と Server Function の失敗、`PlatformError`、HTTP エラー |
| サービス | `HttpServerRequest.HttpServerRequest`、`Scope.Scope`、アプリケーションと HTTP ルートに残る外部要件  |

実行ごとに、現在のリクエスト用の [アプリケーション Layer](./application.md#make) を取得します。
**ホストは本文の完了、失敗、キャンセルまでリクエスト Scope を保持する必要があります。
**
レスポンス生成だけを `Effect.scoped` で囲むと、ストリーミング本文の処理が終わる前にサービスを解放する可能性があります。
HEAD レスポンスは本文が空でも、レスポンスのメタデータを保持します。

Effront はリクエスト本文に既定のサイズ制限を設けません。ネイティブホストやプロキシの制限は引き続き適用されます。
Server Function と Query にアプリケーションの上限を設けるには、HTTP エントリーか[グローバル HTTP ミドルウェア](../guide/http.md#global)で Effect HTTP の `HttpIncomingMessage.MaxBodySize` を指定してください。
上限を超えた場合、Effront は `Content-Length` がなくても React のデコード前に `413` を返します。上限には multipart の境界やヘッダーも含まれます。
スコープ付き Server Function ミドルウェアは本文のデコード後に実行されます。

## makeHttpEffect {#capture}

`makeHttpEffect(application)` は、型付きの失敗を持たない構築用 Effect を返します。
アプリケーションの外部サービスを要求し、その参照を捕捉した再利用可能な HTTP Effect を返します。
返された Effect は HTTP のエラーチャネルを保持し、引き続き現在のリクエストとリクエスト Scope を必要とします。
アプリケーション Layer はリクエストスコープのままです。

- 同じキーのサービスが現在のリクエストにある場合、その値を優先します。
- 構築時の Scope、HTTP リクエストサービス、ルーターサービス、Layer のメモ化状態は捕捉しません。
- 捕捉はサービスの取得や寿命の延長を行いません。所有者は、そのサービスを使うすべてのレスポンス本文の処理が終わるまで保持する必要があります。
- リクエストの完了によって、ホスト所有の捕捉済みサービスが破棄されることはありません。

[Alchemy アダプター](./alchemy.md) は、同じ捕捉と寿命の契約を持つネイティブなアプリケーションソース Effect を受け付けます。
