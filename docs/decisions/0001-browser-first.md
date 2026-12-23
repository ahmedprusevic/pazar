# 0001: Browser first

Date: 2026-12-23. Status: accepted.

## Context

This is a social experiment. A place to meet is empty until people arrive, and most will arrive from a link in a chat app on their phone.

## Decision

- It opens in the browser. No install and no account: an avatar and a nickname are enough, and they are remembered on the device.
- Phones and computers are both supported. When looks and smoothness conflict, phones get less detail.
- The interface is plain TypeScript and DOM. There is too little of it to need a framework.
- Everything is TypeScript in one pnpm workspace, so the browser and the server share the same rules.

## Consequences

- Lower graphics ceiling than an installed game.
- The 3D engine is a 2.8 MB download (compressed), before any part of the city. It downloads while people pick an avatar.
- Without accounts, a ban is easy to get around, and fair voting will need something stronger.
