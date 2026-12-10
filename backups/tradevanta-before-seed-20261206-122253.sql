--
-- PostgreSQL database dump
--

\restrict NLuXfZso4JIcuChSyj7mBoAL3jhhccRrclxNIAWSPlD07shzxZz0lLnmavbAeCy

-- Dumped from database version 16.16 (Debian 16.16-1.pgdg13+1)
-- Dumped by pg_dump version 16.16 (Debian 16.16-1.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: AuditOutcome; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."AuditOutcome" AS ENUM (
    'SUCCESS',
    'DENIED',
    'FAILURE'
);


ALTER TYPE public."AuditOutcome" OWNER TO tradevanta;

--
-- Name: BillingInterval; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."BillingInterval" AS ENUM (
    'MONTHLY',
    'YEARLY'
);


ALTER TYPE public."BillingInterval" OWNER TO tradevanta;

--
-- Name: ContentLevel; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."ContentLevel" AS ENUM (
    'STARTER',
    'ADVANCED',
    'EXPERT'
);


ALTER TYPE public."ContentLevel" OWNER TO tradevanta;

--
-- Name: ContentStatus; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."ContentStatus" AS ENUM (
    'DRAFT',
    'PUBLISHED',
    'ARCHIVED'
);


ALTER TYPE public."ContentStatus" OWNER TO tradevanta;

--
-- Name: JournalVisibility; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."JournalVisibility" AS ENUM (
    'PRIVATE',
    'SHARED'
);


ALTER TYPE public."JournalVisibility" OWNER TO tradevanta;

--
-- Name: PaymentProvider; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."PaymentProvider" AS ENUM (
    'FLUTTERWAVE',
    'INTASEND',
    'MPESA',
    'MANUAL'
);


ALTER TYPE public."PaymentProvider" OWNER TO tradevanta;

--
-- Name: PaymentStatus; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."PaymentStatus" AS ENUM (
    'CREATED',
    'PENDING_PROVIDER',
    'PROVIDER_VERIFIED',
    'LEDGER_POSTED',
    'FAILED',
    'CANCELLED',
    'EXPIRED',
    'REVERSED',
    'REFUNDED'
);


ALTER TYPE public."PaymentStatus" OWNER TO tradevanta;

--
-- Name: RefundStatus; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."RefundStatus" AS ENUM (
    'SUBMITTED',
    'UNDER_REVIEW',
    'APPROVED',
    'REJECTED',
    'PROCESSING',
    'COMPLETED',
    'FAILED',
    'CANCELLED'
);


ALTER TYPE public."RefundStatus" OWNER TO tradevanta;

--
-- Name: RefundType; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."RefundType" AS ENUM (
    'FULL',
    'PARTIAL'
);


ALTER TYPE public."RefundType" OWNER TO tradevanta;

--
-- Name: SubscriptionStatus; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."SubscriptionStatus" AS ENUM (
    'TRIALING',
    'ACTIVE',
    'PAST_DUE',
    'CANCELLED',
    'EXPIRED',
    'REFUND_PROCESSING'
);


ALTER TYPE public."SubscriptionStatus" OWNER TO tradevanta;

--
-- Name: TokenPurpose; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."TokenPurpose" AS ENUM (
    'EMAIL_VERIFICATION',
    'PASSWORD_RESET',
    'MFA_CHALLENGE'
);


ALTER TYPE public."TokenPurpose" OWNER TO tradevanta;

--
-- Name: UserStatus; Type: TYPE; Schema: public; Owner: tradevanta
--

CREATE TYPE public."UserStatus" AS ENUM (
    'PENDING_VERIFICATION',
    'ACTIVE',
    'SUSPENDED',
    'DELETED'
);


ALTER TYPE public."UserStatus" OWNER TO tradevanta;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: AuditLog; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."AuditLog" (
    id text NOT NULL,
    "actorUserId" text,
    action text NOT NULL,
    resource text NOT NULL,
    "resourceId" text,
    outcome public."AuditOutcome" DEFAULT 'SUCCESS'::public."AuditOutcome" NOT NULL,
    "ipAddress" text,
    "userAgent" text,
    metadata jsonb,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."AuditLog" OWNER TO tradevanta;

--
-- Name: AuthSession; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."AuthSession" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "tokenHash" text NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "revokedAt" timestamp(3) without time zone,
    "userAgent" text,
    "ipAddress" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "lastUsedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."AuthSession" OWNER TO tradevanta;

--
-- Name: AuthToken; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."AuthToken" (
    id text NOT NULL,
    "userId" text NOT NULL,
    purpose public."TokenPurpose" NOT NULL,
    "tokenHash" text NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "consumedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."AuthToken" OWNER TO tradevanta;

--
-- Name: AutomationRun; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."AutomationRun" (
    id text NOT NULL,
    "workflowId" text NOT NULL,
    "dedupeKey" text NOT NULL,
    status text DEFAULT 'QUEUED'::text NOT NULL,
    payload jsonb,
    attempts integer DEFAULT 0 NOT NULL,
    "runAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "startedAt" timestamp(3) without time zone,
    "finishedAt" timestamp(3) without time zone,
    error text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."AutomationRun" OWNER TO tradevanta;

--
-- Name: AutomationWorkflow; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."AutomationWorkflow" (
    id text NOT NULL,
    name text NOT NULL,
    description text,
    "triggerType" text NOT NULL,
    "triggerConfig" jsonb NOT NULL,
    "actionType" text NOT NULL,
    "actionConfig" jsonb NOT NULL,
    "templateId" text,
    enabled boolean DEFAULT false NOT NULL,
    "pausedAt" timestamp(3) without time zone,
    "nextRunAt" timestamp(3) without time zone,
    "lastRunAt" timestamp(3) without time zone,
    "createdBy" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."AutomationWorkflow" OWNER TO tradevanta;

--
-- Name: Broker; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Broker" (
    id text NOT NULL,
    name text NOT NULL,
    slug text NOT NULL,
    website text,
    regions text[] DEFAULT ARRAY[]::text[],
    markets text[] DEFAULT ARRAY[]::text[],
    "supportedMethods" text[] DEFAULT ARRAY[]::text[],
    "integrationStatus" text DEFAULT 'UNDER_REVIEW'::text NOT NULL,
    "approvalStatus" text DEFAULT 'PENDING_REVIEW'::text NOT NULL,
    "isActive" boolean DEFAULT false NOT NULL,
    notes text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."Broker" OWNER TO tradevanta;

--
-- Name: BrokerAccount; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."BrokerAccount" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "brokerId" text NOT NULL,
    "externalAccountId" text,
    "displayName" text NOT NULL,
    "accountType" text DEFAULT 'LIVE'::text NOT NULL,
    "baseCurrency" text DEFAULT 'USD'::text NOT NULL,
    "connectionStatus" text DEFAULT 'PENDING_REVIEW'::text NOT NULL,
    "credentialCiphertext" text,
    "credentialIv" text,
    "credentialTag" text,
    "lastSyncedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."BrokerAccount" OWNER TO tradevanta;

--
-- Name: BrokerOrder; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."BrokerOrder" (
    id text NOT NULL,
    "accountId" text NOT NULL,
    "externalId" text,
    instrument text NOT NULL,
    "orderType" text NOT NULL,
    side text NOT NULL,
    quantity numeric(24,8) NOT NULL,
    price numeric(24,10),
    status text NOT NULL,
    "placedAt" timestamp(3) without time zone NOT NULL,
    "rawReference" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."BrokerOrder" OWNER TO tradevanta;

--
-- Name: BrokerPosition; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."BrokerPosition" (
    id text NOT NULL,
    "accountId" text NOT NULL,
    "externalId" text,
    instrument text NOT NULL,
    side text NOT NULL,
    quantity numeric(24,8) NOT NULL,
    "averagePrice" numeric(24,10) NOT NULL,
    "unrealizedPnl" numeric(20,8),
    currency text DEFAULT 'USD'::text NOT NULL,
    "asOf" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."BrokerPosition" OWNER TO tradevanta;

--
-- Name: BrokerSyncRun; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."BrokerSyncRun" (
    id text NOT NULL,
    "accountId" text NOT NULL,
    status text DEFAULT 'REQUESTED'::text NOT NULL,
    "startedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "finishedAt" timestamp(3) without time zone,
    "recordsImported" integer DEFAULT 0 NOT NULL,
    error text
);


ALTER TABLE public."BrokerSyncRun" OWNER TO tradevanta;

--
-- Name: BrokerTransaction; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."BrokerTransaction" (
    id text NOT NULL,
    "accountId" text NOT NULL,
    "externalId" text,
    "transactionType" text NOT NULL,
    amount numeric(20,8) NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    description text,
    "occurredAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."BrokerTransaction" OWNER TO tradevanta;

--
-- Name: Course; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Course" (
    id text NOT NULL,
    slug text NOT NULL,
    title text NOT NULL,
    description text,
    level public."ContentLevel" NOT NULL,
    status public."ContentStatus" DEFAULT 'DRAFT'::public."ContentStatus" NOT NULL,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."Course" OWNER TO tradevanta;

--
-- Name: EconomicEvent; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."EconomicEvent" (
    id text NOT NULL,
    title text NOT NULL,
    country text NOT NULL,
    currency text,
    "eventType" text DEFAULT 'ECONOMIC'::text NOT NULL,
    impact text DEFAULT 'MEDIUM'::text NOT NULL,
    "scheduledAt" timestamp(3) without time zone NOT NULL,
    actual text,
    forecast text,
    previous text,
    "sourceName" text,
    "sourceUrl" text,
    status text DEFAULT 'SCHEDULED'::text NOT NULL,
    "createdBy" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."EconomicEvent" OWNER TO tradevanta;

--
-- Name: Entitlement; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Entitlement" (
    id text NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    description text
);


ALTER TABLE public."Entitlement" OWNER TO tradevanta;

--
-- Name: IntelligenceArticle; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."IntelligenceArticle" (
    id text NOT NULL,
    "sourceId" text NOT NULL,
    "externalId" text,
    title text NOT NULL,
    summary text,
    body text,
    url text NOT NULL,
    category text DEFAULT 'GENERAL'::text NOT NULL,
    region text,
    markets text[] DEFAULT ARRAY[]::text[],
    importance text DEFAULT 'MEDIUM'::text NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    "publishedAt" timestamp(3) without time zone,
    "reviewedAt" timestamp(3) without time zone,
    "reviewedBy" text,
    "createdBy" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."IntelligenceArticle" OWNER TO tradevanta;

--
-- Name: IntelligenceModel; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."IntelligenceModel" (
    id text NOT NULL,
    provider text NOT NULL,
    "modelKey" text NOT NULL,
    "displayName" text NOT NULL,
    version text,
    purpose text DEFAULT 'ANALYSIS'::text NOT NULL,
    status text DEFAULT 'UNCONFIGURED'::text NOT NULL,
    "maxTokens" integer DEFAULT 2000 NOT NULL,
    "dailyQuota" integer DEFAULT 100 NOT NULL,
    "systemPrompt" text,
    config jsonb,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."IntelligenceModel" OWNER TO tradevanta;

--
-- Name: IntelligenceReview; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."IntelligenceReview" (
    id text NOT NULL,
    "itemType" text NOT NULL,
    "itemId" text NOT NULL,
    "issueType" text NOT NULL,
    severity text DEFAULT 'MEDIUM'::text NOT NULL,
    status text DEFAULT 'OPEN'::text NOT NULL,
    description text NOT NULL,
    resolution text,
    "assignedTo" text,
    "reviewedBy" text,
    "reviewedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."IntelligenceReview" OWNER TO tradevanta;

--
-- Name: IntelligenceSource; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."IntelligenceSource" (
    id text NOT NULL,
    name text NOT NULL,
    domain text NOT NULL,
    "sourceType" text DEFAULT 'NEWS'::text NOT NULL,
    regions text[] DEFAULT ARRAY[]::text[],
    markets text[] DEFAULT ARRAY[]::text[],
    "feedUrl" text,
    "trustLevel" text DEFAULT 'REVIEW_REQUIRED'::text NOT NULL,
    "isActive" boolean DEFAULT false NOT NULL,
    "lastFetchedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."IntelligenceSource" OWNER TO tradevanta;

--
-- Name: JournalEntry; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."JournalEntry" (
    id text NOT NULL,
    "userId" text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    "tradeDate" timestamp(3) without time zone,
    instrument text,
    direction text,
    "entryPrice" numeric(20,8),
    "exitPrice" numeric(20,8),
    "pnlMinor" integer,
    currency text DEFAULT 'USD'::text NOT NULL,
    visibility public."JournalVisibility" DEFAULT 'PRIVATE'::public."JournalVisibility" NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."JournalEntry" OWNER TO tradevanta;

--
-- Name: LedgerEntry; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."LedgerEntry" (
    id text NOT NULL,
    "paymentId" text NOT NULL,
    "entryType" text NOT NULL,
    "amountMinor" integer NOT NULL,
    currency text NOT NULL,
    reference text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."LedgerEntry" OWNER TO tradevanta;

--
-- Name: Lesson; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Lesson" (
    id text NOT NULL,
    "courseId" text NOT NULL,
    title text NOT NULL,
    description text,
    "sourceType" text,
    "sourceUrl" text,
    "durationSec" integer,
    status public."ContentStatus" DEFAULT 'DRAFT'::public."ContentStatus" NOT NULL,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."Lesson" OWNER TO tradevanta;

--
-- Name: LessonProgress; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."LessonProgress" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "lessonId" text NOT NULL,
    "completedAt" timestamp(3) without time zone,
    "progressPct" integer DEFAULT 0 NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."LessonProgress" OWNER TO tradevanta;

--
-- Name: MailCampaign; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."MailCampaign" (
    id text NOT NULL,
    name text NOT NULL,
    subject text NOT NULL,
    status text DEFAULT 'DRAFT'::text NOT NULL,
    "senderId" text NOT NULL,
    "templateId" text,
    "scheduledAt" timestamp(3) without time zone,
    "sentAt" timestamp(3) without time zone,
    audience jsonb NOT NULL,
    "createdBy" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."MailCampaign" OWNER TO tradevanta;

--
-- Name: MailCampaignRecipient; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."MailCampaignRecipient" (
    id text NOT NULL,
    "campaignId" text NOT NULL,
    "userId" text NOT NULL,
    email text NOT NULL,
    status text DEFAULT 'QUEUED'::text NOT NULL,
    "providerId" text,
    error text,
    "sentAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."MailCampaignRecipient" OWNER TO tradevanta;

--
-- Name: MailSender; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."MailSender" (
    id text NOT NULL,
    "fromName" text NOT NULL,
    "fromEmail" text NOT NULL,
    domain text NOT NULL,
    "verificationToken" text NOT NULL,
    "verifiedAt" timestamp(3) without time zone,
    provider text DEFAULT 'RESEND'::text NOT NULL,
    "isDefault" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."MailSender" OWNER TO tradevanta;

--
-- Name: MailTemplate; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."MailTemplate" (
    id text NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    subject text NOT NULL,
    "htmlBody" text NOT NULL,
    "textBody" text,
    category text DEFAULT 'MARKETING'::text NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."MailTemplate" OWNER TO tradevanta;

--
-- Name: NotebookEntry; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."NotebookEntry" (
    id text NOT NULL,
    "userId" text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    tags text[],
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."NotebookEntry" OWNER TO tradevanta;

--
-- Name: Payment; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Payment" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "subscriptionId" text,
    "planId" text,
    "merchantReference" text NOT NULL,
    provider public."PaymentProvider" NOT NULL,
    status public."PaymentStatus" DEFAULT 'CREATED'::public."PaymentStatus" NOT NULL,
    "amountMinor" integer NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    "providerReference" text,
    "providerTransactionId" text,
    "idempotencyKey" text NOT NULL,
    "checkoutUrl" text,
    "verifiedAt" timestamp(3) without time zone,
    "postedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "displayAmountMinor" integer,
    "displayCurrency" text,
    "fxRateToUsd" numeric(20,10),
    "failureReason" text,
    "expiresAt" timestamp(3) without time zone,
    "receiptNumber" text
);


ALTER TABLE public."Payment" OWNER TO tradevanta;

--
-- Name: Permission; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Permission" (
    id text NOT NULL,
    key text NOT NULL,
    description text
);


ALTER TABLE public."Permission" OWNER TO tradevanta;

--
-- Name: Plan; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Plan" (
    id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    description text,
    "priceMinor" integer,
    currency text DEFAULT 'USD'::text NOT NULL,
    "interval" public."BillingInterval" DEFAULT 'MONTHLY'::public."BillingInterval" NOT NULL,
    "trialDays" integer DEFAULT 0 NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."Plan" OWNER TO tradevanta;

--
-- Name: PlanEntitlement; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."PlanEntitlement" (
    "planId" text NOT NULL,
    "entitlementId" text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    "limitValue" integer
);


ALTER TABLE public."PlanEntitlement" OWNER TO tradevanta;

--
-- Name: PlatformSetting; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."PlatformSetting" (
    key text NOT NULL,
    value jsonb NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "updatedBy" text
);


ALTER TABLE public."PlatformSetting" OWNER TO tradevanta;

--
-- Name: ProviderWebhookEvent; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."ProviderWebhookEvent" (
    id text NOT NULL,
    provider public."PaymentProvider" NOT NULL,
    "eventKey" text NOT NULL,
    "eventType" text,
    payload jsonb NOT NULL,
    "signatureOk" boolean DEFAULT false NOT NULL,
    "processedAt" timestamp(3) without time zone,
    "processingError" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."ProviderWebhookEvent" OWNER TO tradevanta;

--
-- Name: RefundRequest; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."RefundRequest" (
    id text NOT NULL,
    "paymentId" text NOT NULL,
    "subscriptionId" text,
    "requesterId" text NOT NULL,
    "reviewerId" text,
    type public."RefundType" NOT NULL,
    status public."RefundStatus" DEFAULT 'SUBMITTED'::public."RefundStatus" NOT NULL,
    "amountMinor" integer NOT NULL,
    currency text DEFAULT 'USD'::text NOT NULL,
    reason text NOT NULL,
    explanation text,
    "evidenceUrl" text,
    reference text NOT NULL,
    "adminNote" text,
    "entitlementDowngrade" boolean DEFAULT false NOT NULL,
    "providerReference" text,
    "submittedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "reviewedAt" timestamp(3) without time zone,
    "completedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."RefundRequest" OWNER TO tradevanta;

--
-- Name: Role; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Role" (
    id text NOT NULL,
    key text NOT NULL,
    name text NOT NULL,
    description text
);


ALTER TABLE public."Role" OWNER TO tradevanta;

--
-- Name: RolePermission; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."RolePermission" (
    "roleId" text NOT NULL,
    "permissionId" text NOT NULL
);


ALTER TABLE public."RolePermission" OWNER TO tradevanta;

--
-- Name: Subscription; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."Subscription" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "planId" text NOT NULL,
    status public."SubscriptionStatus" DEFAULT 'TRIALING'::public."SubscriptionStatus" NOT NULL,
    "startsAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "trialEndsAt" timestamp(3) without time zone,
    "currentPeriodStart" timestamp(3) without time zone,
    "currentPeriodEnd" timestamp(3) without time zone,
    "cancelAtPeriodEnd" boolean DEFAULT false NOT NULL,
    "cancelledAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."Subscription" OWNER TO tradevanta;

--
-- Name: TradeRecord; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."TradeRecord" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "accountId" text,
    source text DEFAULT 'MANUAL'::text NOT NULL,
    "externalId" text,
    instrument text NOT NULL,
    direction text NOT NULL,
    quantity numeric(24,8) NOT NULL,
    "entryPrice" numeric(24,10) NOT NULL,
    "exitPrice" numeric(24,10),
    "grossPnl" numeric(20,8),
    commission numeric(20,8) DEFAULT 0 NOT NULL,
    swap numeric(20,8) DEFAULT 0 NOT NULL,
    "netPnl" numeric(20,8),
    currency text DEFAULT 'USD'::text NOT NULL,
    status text DEFAULT 'OPEN'::text NOT NULL,
    "openedAt" timestamp(3) without time zone NOT NULL,
    "closedAt" timestamp(3) without time zone,
    notes text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."TradeRecord" OWNER TO tradevanta;

--
-- Name: User; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."User" (
    id text NOT NULL,
    email text NOT NULL,
    "passwordHash" text NOT NULL,
    "firstName" text,
    "lastName" text,
    phone text,
    "countryCode" text DEFAULT 'KE'::text,
    status public."UserStatus" DEFAULT 'PENDING_VERIFICATION'::public."UserStatus" NOT NULL,
    "emailVerifiedAt" timestamp(3) without time zone,
    "emailMarketingConsent" boolean DEFAULT false NOT NULL,
    "emailUnsubscribedAt" timestamp(3) without time zone,
    "lastLoginAt" timestamp(3) without time zone,
    "failedLoginCount" integer DEFAULT 0 NOT NULL,
    "lockedUntil" timestamp(3) without time zone,
    "mfaEnabled" boolean DEFAULT false NOT NULL,
    "mfaSecretEncrypted" text,
    "mfaFailedCount" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."User" OWNER TO tradevanta;

--
-- Name: UserRole; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public."UserRole" (
    "userId" text NOT NULL,
    "roleId" text NOT NULL,
    "assignedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "assignedBy" text
);


ALTER TABLE public."UserRole" OWNER TO tradevanta;

--
-- Name: _prisma_migrations; Type: TABLE; Schema: public; Owner: tradevanta
--

CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);


ALTER TABLE public._prisma_migrations OWNER TO tradevanta;

--
-- Data for Name: AuditLog; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."AuditLog" (id, "actorUserId", action, resource, "resourceId", outcome, "ipAddress", "userAgent", metadata, "createdAt") FROM stdin;
\.


--
-- Data for Name: AuthSession; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."AuthSession" (id, "userId", "tokenHash", "expiresAt", "revokedAt", "userAgent", "ipAddress", "createdAt", "lastUsedAt") FROM stdin;
\.


--
-- Data for Name: AuthToken; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."AuthToken" (id, "userId", purpose, "tokenHash", "expiresAt", "consumedAt", "createdAt") FROM stdin;
\.


--
-- Data for Name: AutomationRun; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."AutomationRun" (id, "workflowId", "dedupeKey", status, payload, attempts, "runAt", "startedAt", "finishedAt", error, "createdAt") FROM stdin;
\.


--
-- Data for Name: AutomationWorkflow; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."AutomationWorkflow" (id, name, description, "triggerType", "triggerConfig", "actionType", "actionConfig", "templateId", enabled, "pausedAt", "nextRunAt", "lastRunAt", "createdBy", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Broker; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Broker" (id, name, slug, website, regions, markets, "supportedMethods", "integrationStatus", "approvalStatus", "isActive", notes, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: BrokerAccount; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."BrokerAccount" (id, "userId", "brokerId", "externalAccountId", "displayName", "accountType", "baseCurrency", "connectionStatus", "credentialCiphertext", "credentialIv", "credentialTag", "lastSyncedAt", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: BrokerOrder; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."BrokerOrder" (id, "accountId", "externalId", instrument, "orderType", side, quantity, price, status, "placedAt", "rawReference", "createdAt") FROM stdin;
\.


--
-- Data for Name: BrokerPosition; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."BrokerPosition" (id, "accountId", "externalId", instrument, side, quantity, "averagePrice", "unrealizedPnl", currency, "asOf") FROM stdin;
\.


--
-- Data for Name: BrokerSyncRun; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."BrokerSyncRun" (id, "accountId", status, "startedAt", "finishedAt", "recordsImported", error) FROM stdin;
\.


--
-- Data for Name: BrokerTransaction; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."BrokerTransaction" (id, "accountId", "externalId", "transactionType", amount, currency, description, "occurredAt") FROM stdin;
\.


--
-- Data for Name: Course; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Course" (id, slug, title, description, level, status, "sortOrder", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: EconomicEvent; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."EconomicEvent" (id, title, country, currency, "eventType", impact, "scheduledAt", actual, forecast, previous, "sourceName", "sourceUrl", status, "createdBy", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Entitlement; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Entitlement" (id, key, name, description) FROM stdin;
\.


--
-- Data for Name: IntelligenceArticle; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."IntelligenceArticle" (id, "sourceId", "externalId", title, summary, body, url, category, region, markets, importance, status, "publishedAt", "reviewedAt", "reviewedBy", "createdBy", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: IntelligenceModel; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."IntelligenceModel" (id, provider, "modelKey", "displayName", version, purpose, status, "maxTokens", "dailyQuota", "systemPrompt", config, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: IntelligenceReview; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."IntelligenceReview" (id, "itemType", "itemId", "issueType", severity, status, description, resolution, "assignedTo", "reviewedBy", "reviewedAt", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: IntelligenceSource; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."IntelligenceSource" (id, name, domain, "sourceType", regions, markets, "feedUrl", "trustLevel", "isActive", "lastFetchedAt", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: JournalEntry; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."JournalEntry" (id, "userId", title, body, "tradeDate", instrument, direction, "entryPrice", "exitPrice", "pnlMinor", currency, visibility, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: LedgerEntry; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."LedgerEntry" (id, "paymentId", "entryType", "amountMinor", currency, reference, "createdAt") FROM stdin;
\.


--
-- Data for Name: Lesson; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Lesson" (id, "courseId", title, description, "sourceType", "sourceUrl", "durationSec", status, "sortOrder", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: LessonProgress; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."LessonProgress" (id, "userId", "lessonId", "completedAt", "progressPct", "updatedAt") FROM stdin;
\.


--
-- Data for Name: MailCampaign; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."MailCampaign" (id, name, subject, status, "senderId", "templateId", "scheduledAt", "sentAt", audience, "createdBy", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: MailCampaignRecipient; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."MailCampaignRecipient" (id, "campaignId", "userId", email, status, "providerId", error, "sentAt", "createdAt") FROM stdin;
\.


--
-- Data for Name: MailSender; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."MailSender" (id, "fromName", "fromEmail", domain, "verificationToken", "verifiedAt", provider, "isDefault", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: MailTemplate; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."MailTemplate" (id, key, name, subject, "htmlBody", "textBody", category, "isActive", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: NotebookEntry; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."NotebookEntry" (id, "userId", title, body, tags, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Payment; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Payment" (id, "userId", "subscriptionId", "planId", "merchantReference", provider, status, "amountMinor", currency, "providerReference", "providerTransactionId", "idempotencyKey", "checkoutUrl", "verifiedAt", "postedAt", "createdAt", "updatedAt", "displayAmountMinor", "displayCurrency", "fxRateToUsd", "failureReason", "expiresAt", "receiptNumber") FROM stdin;
\.


--
-- Data for Name: Permission; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Permission" (id, key, description) FROM stdin;
\.


--
-- Data for Name: Plan; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Plan" (id, code, name, description, "priceMinor", currency, "interval", "trialDays", "isActive", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: PlanEntitlement; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."PlanEntitlement" ("planId", "entitlementId", enabled, "limitValue") FROM stdin;
\.


--
-- Data for Name: PlatformSetting; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."PlatformSetting" (key, value, "updatedAt", "updatedBy") FROM stdin;
\.


--
-- Data for Name: ProviderWebhookEvent; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."ProviderWebhookEvent" (id, provider, "eventKey", "eventType", payload, "signatureOk", "processedAt", "processingError", "createdAt") FROM stdin;
\.


--
-- Data for Name: RefundRequest; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."RefundRequest" (id, "paymentId", "subscriptionId", "requesterId", "reviewerId", type, status, "amountMinor", currency, reason, explanation, "evidenceUrl", reference, "adminNote", "entitlementDowngrade", "providerReference", "submittedAt", "reviewedAt", "completedAt", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Role; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Role" (id, key, name, description) FROM stdin;
\.


--
-- Data for Name: RolePermission; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."RolePermission" ("roleId", "permissionId") FROM stdin;
\.


--
-- Data for Name: Subscription; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."Subscription" (id, "userId", "planId", status, "startsAt", "trialEndsAt", "currentPeriodStart", "currentPeriodEnd", "cancelAtPeriodEnd", "cancelledAt", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: TradeRecord; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."TradeRecord" (id, "userId", "accountId", source, "externalId", instrument, direction, quantity, "entryPrice", "exitPrice", "grossPnl", commission, swap, "netPnl", currency, status, "openedAt", "closedAt", notes, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: User; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."User" (id, email, "passwordHash", "firstName", "lastName", phone, "countryCode", status, "emailVerifiedAt", "emailMarketingConsent", "emailUnsubscribedAt", "lastLoginAt", "failedLoginCount", "lockedUntil", "mfaEnabled", "mfaSecretEncrypted", "mfaFailedCount", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: UserRole; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public."UserRole" ("userId", "roleId", "assignedAt", "assignedBy") FROM stdin;
\.


--
-- Data for Name: _prisma_migrations; Type: TABLE DATA; Schema: public; Owner: tradevanta
--

COPY public._prisma_migrations (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count) FROM stdin;
0c256b9a-8bab-4aca-aa81-20aff55b4061	17f333989ec46a800f5b7b69bbee0ef021e41a80da5d14e9e7e3c2077baf4480	2026-12-03 16:36:29.119827+00	20261203190000_initial_baseline	\N	\N	2026-12-03 16:36:28.625764+00	1
\.


--
-- Name: AuditLog AuditLog_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AuditLog"
    ADD CONSTRAINT "AuditLog_pkey" PRIMARY KEY (id);


--
-- Name: AuthSession AuthSession_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AuthSession"
    ADD CONSTRAINT "AuthSession_pkey" PRIMARY KEY (id);


--
-- Name: AuthToken AuthToken_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AuthToken"
    ADD CONSTRAINT "AuthToken_pkey" PRIMARY KEY (id);


--
-- Name: AutomationRun AutomationRun_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AutomationRun"
    ADD CONSTRAINT "AutomationRun_pkey" PRIMARY KEY (id);


--
-- Name: AutomationWorkflow AutomationWorkflow_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AutomationWorkflow"
    ADD CONSTRAINT "AutomationWorkflow_pkey" PRIMARY KEY (id);


--
-- Name: BrokerAccount BrokerAccount_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerAccount"
    ADD CONSTRAINT "BrokerAccount_pkey" PRIMARY KEY (id);


--
-- Name: BrokerOrder BrokerOrder_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerOrder"
    ADD CONSTRAINT "BrokerOrder_pkey" PRIMARY KEY (id);


--
-- Name: BrokerPosition BrokerPosition_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerPosition"
    ADD CONSTRAINT "BrokerPosition_pkey" PRIMARY KEY (id);


--
-- Name: BrokerSyncRun BrokerSyncRun_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerSyncRun"
    ADD CONSTRAINT "BrokerSyncRun_pkey" PRIMARY KEY (id);


--
-- Name: BrokerTransaction BrokerTransaction_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerTransaction"
    ADD CONSTRAINT "BrokerTransaction_pkey" PRIMARY KEY (id);


--
-- Name: Broker Broker_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Broker"
    ADD CONSTRAINT "Broker_pkey" PRIMARY KEY (id);


--
-- Name: Course Course_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Course"
    ADD CONSTRAINT "Course_pkey" PRIMARY KEY (id);


--
-- Name: EconomicEvent EconomicEvent_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."EconomicEvent"
    ADD CONSTRAINT "EconomicEvent_pkey" PRIMARY KEY (id);


--
-- Name: Entitlement Entitlement_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Entitlement"
    ADD CONSTRAINT "Entitlement_pkey" PRIMARY KEY (id);


--
-- Name: IntelligenceArticle IntelligenceArticle_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."IntelligenceArticle"
    ADD CONSTRAINT "IntelligenceArticle_pkey" PRIMARY KEY (id);


--
-- Name: IntelligenceModel IntelligenceModel_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."IntelligenceModel"
    ADD CONSTRAINT "IntelligenceModel_pkey" PRIMARY KEY (id);


--
-- Name: IntelligenceReview IntelligenceReview_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."IntelligenceReview"
    ADD CONSTRAINT "IntelligenceReview_pkey" PRIMARY KEY (id);


--
-- Name: IntelligenceSource IntelligenceSource_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."IntelligenceSource"
    ADD CONSTRAINT "IntelligenceSource_pkey" PRIMARY KEY (id);


--
-- Name: JournalEntry JournalEntry_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."JournalEntry"
    ADD CONSTRAINT "JournalEntry_pkey" PRIMARY KEY (id);


--
-- Name: LedgerEntry LedgerEntry_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."LedgerEntry"
    ADD CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY (id);


--
-- Name: LessonProgress LessonProgress_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."LessonProgress"
    ADD CONSTRAINT "LessonProgress_pkey" PRIMARY KEY (id);


--
-- Name: Lesson Lesson_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Lesson"
    ADD CONSTRAINT "Lesson_pkey" PRIMARY KEY (id);


--
-- Name: MailCampaignRecipient MailCampaignRecipient_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."MailCampaignRecipient"
    ADD CONSTRAINT "MailCampaignRecipient_pkey" PRIMARY KEY (id);


--
-- Name: MailCampaign MailCampaign_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."MailCampaign"
    ADD CONSTRAINT "MailCampaign_pkey" PRIMARY KEY (id);


--
-- Name: MailSender MailSender_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."MailSender"
    ADD CONSTRAINT "MailSender_pkey" PRIMARY KEY (id);


--
-- Name: MailTemplate MailTemplate_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."MailTemplate"
    ADD CONSTRAINT "MailTemplate_pkey" PRIMARY KEY (id);


--
-- Name: NotebookEntry NotebookEntry_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."NotebookEntry"
    ADD CONSTRAINT "NotebookEntry_pkey" PRIMARY KEY (id);


--
-- Name: Payment Payment_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_pkey" PRIMARY KEY (id);


--
-- Name: Permission Permission_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Permission"
    ADD CONSTRAINT "Permission_pkey" PRIMARY KEY (id);


--
-- Name: PlanEntitlement PlanEntitlement_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."PlanEntitlement"
    ADD CONSTRAINT "PlanEntitlement_pkey" PRIMARY KEY ("planId", "entitlementId");


--
-- Name: Plan Plan_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Plan"
    ADD CONSTRAINT "Plan_pkey" PRIMARY KEY (id);


--
-- Name: PlatformSetting PlatformSetting_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."PlatformSetting"
    ADD CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY (key);


--
-- Name: ProviderWebhookEvent ProviderWebhookEvent_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."ProviderWebhookEvent"
    ADD CONSTRAINT "ProviderWebhookEvent_pkey" PRIMARY KEY (id);


--
-- Name: RefundRequest RefundRequest_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."RefundRequest"
    ADD CONSTRAINT "RefundRequest_pkey" PRIMARY KEY (id);


--
-- Name: RolePermission RolePermission_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."RolePermission"
    ADD CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId", "permissionId");


--
-- Name: Role Role_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Role"
    ADD CONSTRAINT "Role_pkey" PRIMARY KEY (id);


--
-- Name: Subscription Subscription_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Subscription"
    ADD CONSTRAINT "Subscription_pkey" PRIMARY KEY (id);


--
-- Name: TradeRecord TradeRecord_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."TradeRecord"
    ADD CONSTRAINT "TradeRecord_pkey" PRIMARY KEY (id);


--
-- Name: UserRole UserRole_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."UserRole"
    ADD CONSTRAINT "UserRole_pkey" PRIMARY KEY ("userId", "roleId");


--
-- Name: User User_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);


--
-- Name: _prisma_migrations _prisma_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);


--
-- Name: AuditLog_actorUserId_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON public."AuditLog" USING btree ("actorUserId", "createdAt");


--
-- Name: AuditLog_resource_resourceId_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "AuditLog_resource_resourceId_createdAt_idx" ON public."AuditLog" USING btree (resource, "resourceId", "createdAt");


--
-- Name: AuthSession_tokenHash_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "AuthSession_tokenHash_key" ON public."AuthSession" USING btree ("tokenHash");


--
-- Name: AuthSession_userId_expiresAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "AuthSession_userId_expiresAt_idx" ON public."AuthSession" USING btree ("userId", "expiresAt");


--
-- Name: AuthToken_tokenHash_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "AuthToken_tokenHash_key" ON public."AuthToken" USING btree ("tokenHash");


--
-- Name: AuthToken_userId_purpose_expiresAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "AuthToken_userId_purpose_expiresAt_idx" ON public."AuthToken" USING btree ("userId", purpose, "expiresAt");


--
-- Name: AutomationRun_dedupeKey_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "AutomationRun_dedupeKey_key" ON public."AutomationRun" USING btree ("dedupeKey");


--
-- Name: AutomationRun_status_runAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "AutomationRun_status_runAt_idx" ON public."AutomationRun" USING btree (status, "runAt");


--
-- Name: AutomationWorkflow_enabled_triggerType_nextRunAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "AutomationWorkflow_enabled_triggerType_nextRunAt_idx" ON public."AutomationWorkflow" USING btree (enabled, "triggerType", "nextRunAt");


--
-- Name: BrokerAccount_brokerId_connectionStatus_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "BrokerAccount_brokerId_connectionStatus_idx" ON public."BrokerAccount" USING btree ("brokerId", "connectionStatus");


--
-- Name: BrokerAccount_userId_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "BrokerAccount_userId_createdAt_idx" ON public."BrokerAccount" USING btree ("userId", "createdAt");


--
-- Name: BrokerOrder_accountId_externalId_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "BrokerOrder_accountId_externalId_key" ON public."BrokerOrder" USING btree ("accountId", "externalId");


--
-- Name: BrokerOrder_accountId_placedAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "BrokerOrder_accountId_placedAt_idx" ON public."BrokerOrder" USING btree ("accountId", "placedAt");


--
-- Name: BrokerPosition_accountId_asOf_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "BrokerPosition_accountId_asOf_idx" ON public."BrokerPosition" USING btree ("accountId", "asOf");


--
-- Name: BrokerPosition_accountId_externalId_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "BrokerPosition_accountId_externalId_key" ON public."BrokerPosition" USING btree ("accountId", "externalId");


--
-- Name: BrokerSyncRun_accountId_startedAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "BrokerSyncRun_accountId_startedAt_idx" ON public."BrokerSyncRun" USING btree ("accountId", "startedAt");


--
-- Name: BrokerTransaction_accountId_externalId_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "BrokerTransaction_accountId_externalId_key" ON public."BrokerTransaction" USING btree ("accountId", "externalId");


--
-- Name: BrokerTransaction_accountId_occurredAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "BrokerTransaction_accountId_occurredAt_idx" ON public."BrokerTransaction" USING btree ("accountId", "occurredAt");


--
-- Name: Broker_isActive_approvalStatus_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "Broker_isActive_approvalStatus_idx" ON public."Broker" USING btree ("isActive", "approvalStatus");


--
-- Name: Broker_slug_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Broker_slug_key" ON public."Broker" USING btree (slug);


--
-- Name: Course_slug_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Course_slug_key" ON public."Course" USING btree (slug);


--
-- Name: EconomicEvent_scheduledAt_impact_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "EconomicEvent_scheduledAt_impact_idx" ON public."EconomicEvent" USING btree ("scheduledAt", impact);


--
-- Name: Entitlement_key_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Entitlement_key_key" ON public."Entitlement" USING btree (key);


--
-- Name: IntelligenceArticle_category_importance_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "IntelligenceArticle_category_importance_idx" ON public."IntelligenceArticle" USING btree (category, importance);


--
-- Name: IntelligenceArticle_sourceId_externalId_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "IntelligenceArticle_sourceId_externalId_key" ON public."IntelligenceArticle" USING btree ("sourceId", "externalId");


--
-- Name: IntelligenceArticle_status_publishedAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "IntelligenceArticle_status_publishedAt_idx" ON public."IntelligenceArticle" USING btree (status, "publishedAt");


--
-- Name: IntelligenceModel_provider_modelKey_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "IntelligenceModel_provider_modelKey_key" ON public."IntelligenceModel" USING btree (provider, "modelKey");


--
-- Name: IntelligenceReview_itemType_itemId_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "IntelligenceReview_itemType_itemId_idx" ON public."IntelligenceReview" USING btree ("itemType", "itemId");


--
-- Name: IntelligenceReview_status_severity_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "IntelligenceReview_status_severity_createdAt_idx" ON public."IntelligenceReview" USING btree (status, severity, "createdAt");


--
-- Name: IntelligenceSource_domain_sourceType_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "IntelligenceSource_domain_sourceType_key" ON public."IntelligenceSource" USING btree (domain, "sourceType");


--
-- Name: IntelligenceSource_isActive_sourceType_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "IntelligenceSource_isActive_sourceType_idx" ON public."IntelligenceSource" USING btree ("isActive", "sourceType");


--
-- Name: JournalEntry_userId_tradeDate_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "JournalEntry_userId_tradeDate_idx" ON public."JournalEntry" USING btree ("userId", "tradeDate");


--
-- Name: LedgerEntry_paymentId_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "LedgerEntry_paymentId_createdAt_idx" ON public."LedgerEntry" USING btree ("paymentId", "createdAt");


--
-- Name: LedgerEntry_reference_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "LedgerEntry_reference_key" ON public."LedgerEntry" USING btree (reference);


--
-- Name: LessonProgress_userId_lessonId_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "LessonProgress_userId_lessonId_key" ON public."LessonProgress" USING btree ("userId", "lessonId");


--
-- Name: Lesson_courseId_status_sortOrder_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "Lesson_courseId_status_sortOrder_idx" ON public."Lesson" USING btree ("courseId", status, "sortOrder");


--
-- Name: MailCampaignRecipient_campaignId_status_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "MailCampaignRecipient_campaignId_status_idx" ON public."MailCampaignRecipient" USING btree ("campaignId", status);


--
-- Name: MailCampaignRecipient_campaignId_userId_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "MailCampaignRecipient_campaignId_userId_key" ON public."MailCampaignRecipient" USING btree ("campaignId", "userId");


--
-- Name: MailCampaign_status_scheduledAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "MailCampaign_status_scheduledAt_idx" ON public."MailCampaign" USING btree (status, "scheduledAt");


--
-- Name: MailSender_fromEmail_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "MailSender_fromEmail_key" ON public."MailSender" USING btree ("fromEmail");


--
-- Name: MailSender_verificationToken_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "MailSender_verificationToken_key" ON public."MailSender" USING btree ("verificationToken");


--
-- Name: MailTemplate_key_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "MailTemplate_key_key" ON public."MailTemplate" USING btree (key);


--
-- Name: NotebookEntry_userId_updatedAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "NotebookEntry_userId_updatedAt_idx" ON public."NotebookEntry" USING btree ("userId", "updatedAt");


--
-- Name: Payment_idempotencyKey_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON public."Payment" USING btree ("idempotencyKey");


--
-- Name: Payment_merchantReference_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Payment_merchantReference_key" ON public."Payment" USING btree ("merchantReference");


--
-- Name: Payment_providerReference_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Payment_providerReference_key" ON public."Payment" USING btree ("providerReference");


--
-- Name: Payment_providerTransactionId_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Payment_providerTransactionId_key" ON public."Payment" USING btree ("providerTransactionId");


--
-- Name: Payment_receiptNumber_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Payment_receiptNumber_key" ON public."Payment" USING btree ("receiptNumber");


--
-- Name: Payment_status_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "Payment_status_createdAt_idx" ON public."Payment" USING btree (status, "createdAt");


--
-- Name: Payment_userId_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "Payment_userId_createdAt_idx" ON public."Payment" USING btree ("userId", "createdAt");


--
-- Name: Permission_key_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Permission_key_key" ON public."Permission" USING btree (key);


--
-- Name: Plan_code_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Plan_code_key" ON public."Plan" USING btree (code);


--
-- Name: ProviderWebhookEvent_processedAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "ProviderWebhookEvent_processedAt_idx" ON public."ProviderWebhookEvent" USING btree ("processedAt");


--
-- Name: ProviderWebhookEvent_provider_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "ProviderWebhookEvent_provider_createdAt_idx" ON public."ProviderWebhookEvent" USING btree (provider, "createdAt");


--
-- Name: ProviderWebhookEvent_provider_eventKey_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "ProviderWebhookEvent_provider_eventKey_key" ON public."ProviderWebhookEvent" USING btree (provider, "eventKey");


--
-- Name: RefundRequest_paymentId_status_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "RefundRequest_paymentId_status_idx" ON public."RefundRequest" USING btree ("paymentId", status);


--
-- Name: RefundRequest_providerReference_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "RefundRequest_providerReference_key" ON public."RefundRequest" USING btree ("providerReference");


--
-- Name: RefundRequest_reference_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "RefundRequest_reference_key" ON public."RefundRequest" USING btree (reference);


--
-- Name: RefundRequest_status_submittedAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "RefundRequest_status_submittedAt_idx" ON public."RefundRequest" USING btree (status, "submittedAt");


--
-- Name: Role_key_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "Role_key_key" ON public."Role" USING btree (key);


--
-- Name: Subscription_currentPeriodEnd_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "Subscription_currentPeriodEnd_idx" ON public."Subscription" USING btree ("currentPeriodEnd");


--
-- Name: Subscription_userId_status_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "Subscription_userId_status_idx" ON public."Subscription" USING btree ("userId", status);


--
-- Name: TradeRecord_accountId_externalId_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "TradeRecord_accountId_externalId_key" ON public."TradeRecord" USING btree ("accountId", "externalId");


--
-- Name: TradeRecord_userId_instrument_openedAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "TradeRecord_userId_instrument_openedAt_idx" ON public."TradeRecord" USING btree ("userId", instrument, "openedAt");


--
-- Name: TradeRecord_userId_source_closedAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "TradeRecord_userId_source_closedAt_idx" ON public."TradeRecord" USING btree ("userId", source, "closedAt");


--
-- Name: UserRole_roleId_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "UserRole_roleId_idx" ON public."UserRole" USING btree ("roleId");


--
-- Name: User_email_key; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email);


--
-- Name: User_status_createdAt_idx; Type: INDEX; Schema: public; Owner: tradevanta
--

CREATE INDEX "User_status_createdAt_idx" ON public."User" USING btree (status, "createdAt");


--
-- Name: AuditLog AuditLog_actorUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AuditLog"
    ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: AuthSession AuthSession_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AuthSession"
    ADD CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: AuthToken AuthToken_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AuthToken"
    ADD CONSTRAINT "AuthToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: AutomationRun AutomationRun_workflowId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AutomationRun"
    ADD CONSTRAINT "AutomationRun_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES public."AutomationWorkflow"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: AutomationWorkflow AutomationWorkflow_templateId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."AutomationWorkflow"
    ADD CONSTRAINT "AutomationWorkflow_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES public."MailTemplate"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: BrokerAccount BrokerAccount_brokerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerAccount"
    ADD CONSTRAINT "BrokerAccount_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES public."Broker"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BrokerOrder BrokerOrder_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerOrder"
    ADD CONSTRAINT "BrokerOrder_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."BrokerAccount"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: BrokerPosition BrokerPosition_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerPosition"
    ADD CONSTRAINT "BrokerPosition_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."BrokerAccount"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: BrokerSyncRun BrokerSyncRun_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerSyncRun"
    ADD CONSTRAINT "BrokerSyncRun_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."BrokerAccount"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: BrokerTransaction BrokerTransaction_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."BrokerTransaction"
    ADD CONSTRAINT "BrokerTransaction_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."BrokerAccount"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: IntelligenceArticle IntelligenceArticle_sourceId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."IntelligenceArticle"
    ADD CONSTRAINT "IntelligenceArticle_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES public."IntelligenceSource"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: JournalEntry JournalEntry_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."JournalEntry"
    ADD CONSTRAINT "JournalEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: LedgerEntry LedgerEntry_paymentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."LedgerEntry"
    ADD CONSTRAINT "LedgerEntry_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES public."Payment"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: LessonProgress LessonProgress_lessonId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."LessonProgress"
    ADD CONSTRAINT "LessonProgress_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES public."Lesson"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: LessonProgress LessonProgress_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."LessonProgress"
    ADD CONSTRAINT "LessonProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Lesson Lesson_courseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Lesson"
    ADD CONSTRAINT "Lesson_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES public."Course"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: MailCampaignRecipient MailCampaignRecipient_campaignId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."MailCampaignRecipient"
    ADD CONSTRAINT "MailCampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES public."MailCampaign"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: MailCampaignRecipient MailCampaignRecipient_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."MailCampaignRecipient"
    ADD CONSTRAINT "MailCampaignRecipient_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: MailCampaign MailCampaign_senderId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."MailCampaign"
    ADD CONSTRAINT "MailCampaign_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES public."MailSender"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: MailCampaign MailCampaign_templateId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."MailCampaign"
    ADD CONSTRAINT "MailCampaign_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES public."MailTemplate"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: NotebookEntry NotebookEntry_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."NotebookEntry"
    ADD CONSTRAINT "NotebookEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Payment Payment_planId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_planId_fkey" FOREIGN KEY ("planId") REFERENCES public."Plan"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Payment Payment_subscriptionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES public."Subscription"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Payment Payment_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PlanEntitlement PlanEntitlement_entitlementId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."PlanEntitlement"
    ADD CONSTRAINT "PlanEntitlement_entitlementId_fkey" FOREIGN KEY ("entitlementId") REFERENCES public."Entitlement"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: PlanEntitlement PlanEntitlement_planId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."PlanEntitlement"
    ADD CONSTRAINT "PlanEntitlement_planId_fkey" FOREIGN KEY ("planId") REFERENCES public."Plan"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: RefundRequest RefundRequest_paymentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."RefundRequest"
    ADD CONSTRAINT "RefundRequest_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES public."Payment"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RefundRequest RefundRequest_requesterId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."RefundRequest"
    ADD CONSTRAINT "RefundRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RefundRequest RefundRequest_reviewerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."RefundRequest"
    ADD CONSTRAINT "RefundRequest_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: RefundRequest RefundRequest_subscriptionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."RefundRequest"
    ADD CONSTRAINT "RefundRequest_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES public."Subscription"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: RolePermission RolePermission_permissionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."RolePermission"
    ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES public."Permission"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: RolePermission RolePermission_roleId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."RolePermission"
    ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES public."Role"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Subscription Subscription_planId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Subscription"
    ADD CONSTRAINT "Subscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES public."Plan"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Subscription Subscription_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."Subscription"
    ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TradeRecord TradeRecord_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."TradeRecord"
    ADD CONSTRAINT "TradeRecord_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."BrokerAccount"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: UserRole UserRole_roleId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."UserRole"
    ADD CONSTRAINT "UserRole_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES public."Role"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: UserRole UserRole_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: tradevanta
--

ALTER TABLE ONLY public."UserRole"
    ADD CONSTRAINT "UserRole_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict NLuXfZso4JIcuChSyj7mBoAL3jhhccRrclxNIAWSPlD07shzxZz0lLnmavbAeCy

