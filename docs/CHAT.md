# Family chat

Chat is only between people in the same family. It is not a public inbox.

The mobile app must send `Authorization: Bearer` and `x-api-key`.

## Block

`POST /chat/blocks` `{ "userId": "<uuid>" }`

The blocked person can no longer send a message or open that conversation. The blocker also cannot send until they unblock. `GET /chat/conversations` hides the thread from the person who was blocked.

`DELETE /chat/blocks/:userId` removes the block.

`GET /chat/blocks` lists people the caller blocked.

## Messages

`POST /chat/messages` `{ "recipientId": "<uuid>", "body": "..." }`

Returns **403** `You cannot message this user` when a block exists in either direction, or when the two users are not in the same family.

`GET /chat/messages?with=<uuid>` reads one conversation. The same 403 is returned to the person who was blocked.

`GET /chat/conversations` lists the caller's threads.

`DELETE /chat/messages/:id` deletes one message the caller sent. It is hidden from both people.

`POST /chat/messages/delete` deletes a selection:

```json
{ "ids": ["<message-uuid>", "<message-uuid>"] }
```

Up to 100 ids. Every id must be a message the caller sent. If one belongs to the other person, the request returns **403** and none of them are deleted.

## Report

`POST /chat/reports`

```json
{ "reportedUserId": "<uuid>", "messageId": "<uuid>", "reason": "Abusive message" }
```

`messageId` is optional. Admins review these at `GET /admin/chat/reports` and mark them with `PATCH /admin/chat/reports/:id` `{ "status": "reviewed" }` or `"dismissed"`.
