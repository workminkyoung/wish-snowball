# Wish Snowball

크리스마스에 받고 싶은 선물을 스노우볼에 담아 링크로 보내는 웹페이지입니다.

- 만드는 사람: 선물 사진을 올리고 디자인(Midnight · Olive · Ivory)을 고른 뒤 링크를 보냅니다.
- 받는 사람: 링크를 열고 폰을 흔들면 눈보라 속에서 선물이 나타납니다.

페이지는 정적 파일(`index.html` 한 개)이고, 공유 링크에는 짧은 ID만 담깁니다(`…/wish-snowball/#Ab3dE9xQ2k`). 사진과 메시지는 `worker/`의 Cloudflare Worker가 KV에 저장하고 90일 뒤 자동으로 지웁니다. 예전에 만든 긴 링크(`#w1.…`)는 사진을 링크 안에 담고 있어서 계속 열립니다.

## Worker 배포

처음 한 번만 하면 됩니다. Cloudflare 계정이 필요합니다(무료 요금제로 충분합니다).

1. `npx wrangler login`으로 Cloudflare에 로그인합니다.
2. `worker` 폴더에서 `npx wrangler kv namespace create WISHES`를 실행하고, 출력된 `id`를 `worker/wrangler.toml`의 `REPLACE_WITH_KV_NAMESPACE_ID` 자리에 넣습니다.
3. `worker` 폴더에서 `npx wrangler deploy`를 실행합니다.
4. 출력된 주소(`https://wish-snowball.<서브도메인>.workers.dev`)를 `index.html`의 `WISH_API`에 넣고 GitHub Pages에 배포합니다.

보관 기간은 `worker/wrangler.toml`의 `TTL_DAYS`로 바꿀 수 있습니다. 바꾸면 `index.html` 결과 영역의 안내 문구도 함께 고칩니다.

## 로컬 확인

- Worker 테스트: `node worker/test.mjs` (계정 없이 메모리 저장소로 실행합니다)
- 페이지를 `localhost`에서 열면 `http://127.0.0.1:8787`의 Worker를 사용합니다. `worker` 폴더에서 `npx wrangler dev`로 띄울 수 있습니다.
