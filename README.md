# Bitespeed Identity Reconciliation

Node.js web service for FluxKart.com / Bitespeed: identify and link contacts across orders (email/phone) and return a consolidated view.

## Setup

```bash
npm install
```

## Run

```bash
npm start
```

Server runs at `http://localhost:3000` (or `PORT` env).

## API

### POST /identify

**Request body (JSON):**

- `email` (optional): string
- `phoneNumber` (optional): string or number

At least one of `email` or `phoneNumber` must be present.

**Response (200):**

```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["lorraine@hillvalley.edu", "mcfly@hillvalley.edu"],
    "phoneNumbers": ["123456"],
    "secondaryContactIds": [23]
  }
}
```

- **primaryContatctId**: ID of the primary contact (oldest in the link chain).
- **emails**: All unique emails in the cluster, primary first.
- **phoneNumbers**: All unique phone numbers in the cluster, primary first.
- **secondaryContactIds**: IDs of all secondary contacts in the cluster.

## Behaviour

- **No match**: Creates a new primary contact and returns it with `secondaryContactIds: []`.
- **Match with new info**: Creates a secondary contact linked to the primary and returns the consolidated contact.
- **Two clusters linked** (e.g. email in one, phone in another): The older primary stays primary; the newer one becomes secondary and is linked to the older. Response is the merged contact.

## Tech

- **Runtime**: Node.js
- **Framework**: Express
- **DB**: SQLite (better-sqlite3), file `contacts.db` in project root.

## Example requests

```bash
# New contact
curl -X POST http://localhost:3000/identify -H "Content-Type: application/json" -d "{\"email\":\"lorraine@hillvalley.edu\",\"phoneNumber\":\"123456\"}"

# Same customer, new email → creates secondary
curl -X POST http://localhost:3000/identify -H "Content-Type: application/json" -d "{\"email\":\"mcfly@hillvalley.edu\",\"phoneNumber\":\"123456\"}"

# Any of these return the same consolidated contact
curl -X POST http://localhost:3000/identify -H "Content-Type: application/json" -d "{\"phoneNumber\":\"123456\"}"
curl -X POST http://localhost:3000/identify -H "Content-Type: application/json" -d "{\"email\":\"lorraine@hillvalley.edu\"}"
curl -X POST http://localhost:3000/identify -H "Content-Type: application/json" -d "{\"email\":\"mcfly@hillvalley.edu\"}"
```
