# Hustly TeamPilot

## Phát triển cục bộ

Dùng Node.js 22 (từ 22.12 trở lên). Chạy `npm ci` rồi `npm run dev` và mở `http://localhost:3000`.

### Biến môi trường

- `NINEROUTER_BASE_URL`
- `NINEROUTER_API_KEY`
- `NINEROUTER_MODEL`
- `OPEN_ROUTER_API_KEY`
- `OPEN_ROUTER_MODEL`
- `PORT`
- `NODE_ENV`
- `DISABLE_HMR`

## Kiểm tra và chạy bản production

```sh
npm run lint
npm test
npm run build
npm start
```

`npm start` phục vụ ứng dụng từ thư mục `dist/`.

## Docker

```sh
docker build -t teampilot .
docker run --rm -p 8080:8080 teampilot
```

## Triển khai lên Cloud Run

Thay `PROJECT_ID` bằng mã dự án Google Cloud. Nếu dùng AI trực tiếp, cấu hình khóa API từ Secret Manager.

```sh
gcloud run deploy teampilot --source . --project PROJECT_ID --region asia-southeast1 --allow-unauthenticated
```
