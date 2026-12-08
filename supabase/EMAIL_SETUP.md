# 선정 안내 이메일 설정 (처음 1회)

> **보내는 방법은 2가지**예요. 아래 "2-B. 내 네이버·구글 메일로 직접 보내기(SMTP)"를 쓰거나, 기존 "2. Resend"를 쓰세요. 함수가 Secrets 에 `SMTP_HOST` 가 있으면 SMTP, 없으면 Resend 를 자동으로 써요.

신청자가 선정되면 사이트가 **Supabase Edge Function**을 통해 **Resend**(메일 발송 서비스)로 안내 메일을 보냅니다.
아래 설정이 끝나기 전에는 선정은 정상 처리되고, 메일만 "메일을 보내지 못했어요"로 표시됩니다.

## 1. DB 준비
SQL Editor에서 `007_email_notify.sql` 실행 (006까지 끝낸 뒤).

## 2. 메일 발송 서비스(Resend) 준비
1. resend.com 가입
2. **Domains**에서 **내 도메인**을 추가하고, 안내하는 DNS 값(TXT/CNAME)을 도메인 등록 업체 화면에 입력해 인증
   - **[Uncertain]** 인증된 도메인이 없으면 아무 신청자에게나 메일을 보낼 수 없는 것으로 알고 있습니다(테스트용 주소는 본인 메일로만 가능). 도메인이 없다면 먼저 구매해야 합니다(연 1~2만 원대 안팎, 업체별 상이).
3. **API Keys**에서 키 생성 → 복사해 두기 (비밀번호처럼 취급, 채팅/코드에 올리지 마세요)
4. 요금·무료 한도는 resend.com/pricing 에서 확인

## 2-B. 내 네이버·구글 메일로 직접 보내기 (SMTP)
도메인이 없어도 시작할 수 있지만, **스팸함으로 가기 쉽고 하루 발송량이 작아요.** 선정 안내처럼 소량일 때만 권장해요.
1. **네이버 메일** → 환경설정 → **POP3/IMAP 설정**에서 **IMAP/SMTP 사용**을 켜기
2. 네이버 계정에 2단계 인증을 쓰고 있으면 **애플리케이션 비밀번호**를 발급 (일반 로그인 비밀번호 대신 이 값을 써요). 비밀번호는 채팅·코드·화면에 올리지 마세요.
3. Supabase **Edge Functions → Secrets** 에 아래 5개 추가
   - `SMTP_HOST` = `smtp.naver.com`
   - `SMTP_PORT` = `465`  (587 이 아니라 **465** 를 권장해요. 아래 [Uncertain] 참고)
   - `SMTP_USER` = 네이버 아이디 (예: `내아이디@naver.com` 형식이 필요하면 전체 주소)
   - `SMTP_PASS` = 2번의 애플리케이션 비밀번호
   - `MAIL_FROM` = `우리들 체험단 <내아이디@naver.com>`  (**보내는 사람 주소는 SMTP_USER 계정 주소와 같아야** 네이버가 막지 않아요)
4. 함수는 3번 항목(함수 올리기)과 같이 `notify-selected` 를 다시 Deploy 해야 SMTP 코드가 적용돼요.
5. 구글(Gmail)을 쓰려면 `SMTP_HOST`=`smtp.gmail.com`, `SMTP_PORT`=`465`, 앱 비밀번호(2단계 인증 필요)를 써요.

**[Uncertain] 꼭 알아둘 점 (직접 검증하지 못했어요)**
- Supabase Edge Functions 는 보안상 SMTP 포트(25, 587)를 막는다는 안내가 있고(공식 문서는 확인하지 못했어요), 465 가 열려 있는지는 확인된 바 없어요. **465 로 시험해서 실패하면 SMTP 는 이 환경에서 안 되는 것**이고, 그때는 Resend(2번)처럼 인터넷(HTTPS)으로 보내는 방식을 쓰는 게 가장 확실해요.
- 네이버·구글의 하루 발송 한도는 확인하지 못했어요. 각 서비스 공식 도움말을 확인하세요.
- SMTP 코드는 실제 메일 서버에 연결해 시험하지 못했어요. 시험(4번)에서 꼭 확인하세요.

## 3. Supabase에 함수 올리기 (코드 몰라도 가능)
1. Supabase 왼쪽 메뉴 **Edge Functions → Deploy a new function → Via Editor**
2. 함수 이름: `notify-selected`
3. 저장소의 `supabase/functions/notify-selected/index.ts` 내용을 전부 붙여넣고 **Deploy**
4. **Edge Functions → Secrets**(또는 Manage secrets)에서 아래 두 개 추가
   - `RESEND_API_KEY` = 2번에서 만든 키
   - `MAIL_FROM` = `우리들 체험단 <no-reply@내도메인.com>`
5. `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` 는 Supabase가 자동으로 넣어 줍니다.
   (service_role 키는 절대 채팅·코드에 붙여넣지 마세요)

## 4. 시험
체험단 등록 → (로그아웃 상태에서) **본인 이메일**로 신청 → 내 체험단 관리에서 **선정** → 메일함(스팸함 포함) 확인
