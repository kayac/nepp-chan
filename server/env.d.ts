/**
 * Workers シークレット（wrangler secret put で設定する変数）の型定義。
 * worker-configuration.d.ts は wrangler types で上書きされるため、
 * シークレットはこのファイルで宣言する。
 */
interface CloudflareBindings {
  SENTRY_DSN: string;
  JWT_SECRET: string;
  RESOURCE_ID_HASH_SECRET: string;
  TWILIO_ACCOUNT_SID: string;
  TWILIO_API_KEY_SID: string;
  TWILIO_API_KEY_SECRET: string;
  TWILIO_TWIML_APP_SID: string;
  CALL_TOKEN_SECRET: string;
  TYPESAFE_API_KEY: string;
  ELEVENLABS_NEWYEAR_AGENT_ID?: string;
}
