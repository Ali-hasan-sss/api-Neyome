# Family chat

Chat is only between people in the same family. It is not a public inbox.

The mobile app must send `Authorization: Bearer` and `x-api-key` on HTTP calls. The same two values are required to open the realtime socket.

Swagger tag **Chat** repeats the connection contract. This file is the full reference.

## Realtime connection

Namespace: `/chat` on the API host. Engine path: `/socket.io`.

```js
import { io } from 'socket.io-client';

const socket = io('https://api.neyome.com/chat', {
  path: '/socket.io',
  transports: ['websocket'],
  auth: {
    token: accessToken,
    apiKey: API_KEY,
  },
});
```

| Handshake field | Where | Required |
|-----------------|-------|----------|
| `auth.token` | JWT from login. `Authorization: Bearer <jwt>` is also accepted | yes |
| `auth.apiKey` | Same value as `x-api-key`. The `x-api-key` header is also accepted | yes when `API_KEY` is set |

A rejected handshake emits `chat:error` `{ "message": "Unauthorized" }` and the socket closes. A native app sends no `Origin`; that is allowed. Browser origins must be listed in `FRONTEND_CORS_ORIGINS` or `ADMIN_CORS_ORIGINS`.

After connect, the socket joins the room `user:<userId>`. Reconnect with the same `auth` object. Socket.IO does that automatically.

### Client emits

Every event can take an acknowledgement callback. Success is `{ "success": true, "data": ..., "message": "..." }`. Failure is `{ "success": false, "statusCode": 403, "message": "..." }` and nothing is written.

| Event | Payload | Result |
|-------|---------|--------|
| `chat:send` | `{ "recipientId": "<uuid>", "body": "..." }` | Saves the message. `data` is the message |
| `chat:delete` | `{ "ids": ["<uuid>"] }` | Up to 100 ids. All must belong to the caller, or nothing is deleted |
| `chat:typing` | `{ "recipientId": "<uuid>", "typing": true }` | Not stored. Delivered only when the two people can message each other |

### Server emits

| Event | Payload | Who receives it |
|-------|---------|-----------------|
| `chat:message` | Message `{ id, senderId, recipientId, body, createdAt }` | Sender and recipient, including messages created by `POST /chat/messages` |
| `chat:deleted` | `{ "ids": ["<uuid>"] }` | Both people in those messages |
| `chat:typing` | `{ "userId": "<uuid>", "typing": true }` | The other person only |

Upsert `chat:message` by `id`. The sending device also receives the event, because the same user may have another device open, and the ack already returned the same object.

Block rules are unchanged: if either person blocked the other, `chat:send` and `chat:typing` fail and no event is delivered.

## Block

`POST /chat/blocks` `{ "userId": "<uuid>" }`

The blocked person can no longer send a message or open that conversation. The blocker also cannot send until they unblock. `GET /chat/conversations` hides the thread from the person who was blocked.

`DELETE /chat/blocks/:userId` removes the block.

`GET /chat/blocks` lists people the caller blocked.

## Messages

`POST /chat/messages` `{ "recipientId": "<uuid>", "body": "..." }`

Returns **403** `You cannot message this user` when a block exists in either direction, or when the two users are not in the same family. A successful send is also pushed as `chat:message`.

`GET /chat/messages?with=<uuid>` reads one conversation. The same 403 is returned to the person who was blocked.

`GET /chat/conversations` lists the caller's threads.

`DELETE /chat/messages/:id` deletes one message the caller sent. It is hidden from both people.

`POST /chat/messages/delete` deletes a selection:

```json
{ "ids": ["<message-uuid>", "<message-uuid>"] }
```

Up to 100 ids. Every id must be a message the caller sent. If one belongs to the other person, the request returns **403** and none of them are deleted. A successful delete is also pushed as `chat:deleted`.

## Report

`POST /chat/reports`

```json
{ "reportedUserId": "<uuid>", "messageId": "<uuid>", "reason": "Abusive message" }
```

`messageId` is optional. Admins review these at `GET /admin/chat/reports` and mark them with `PATCH /admin/chat/reports/:id` `{ "status": "reviewed" }` or `"dismissed"`.
