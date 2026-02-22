# 이룬환경 쿠폰 관리자 (Firebase 버전)

## 목적
- 쿠폰 생성 / 사용완료 처리 / 내역 / 쿠폰 이미지(PNG) 생성+다운로드
- Firestore에 저장(폰 바꿔도 데이터 유지)
- Firebase Auth 로그인(사장님 계정만 사용)

## 실행(로컬)
```bash
npm install
cp .env.example .env.local
# .env.local 값 채우기
npm run dev
```

## 배포(설치 없이 운영)
- GitHub에 업로드 → Vercel Import → 환경변수 설정 → Deploy
