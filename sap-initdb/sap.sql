--
-- PostgreSQL database dump
--

\restrict 3Ln0JRfFznpqpnNPkH3M8JRwOqzm73SW1NiM94YZomamUj0OYn2jeHYzphuzWEa

-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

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

ALTER TABLE IF EXISTS ONLY public.workflow_templates DROP CONSTRAINT IF EXISTS workflow_templates_supersedes_fkey;
ALTER TABLE IF EXISTS ONLY public.workflow_templates DROP CONSTRAINT IF EXISTS workflow_templates_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.trunk_items DROP CONSTRAINT IF EXISTS trunk_items_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.trunk_changes DROP CONSTRAINT IF EXISTS trunk_changes_trigger_requirement_id_fkey;
ALTER TABLE IF EXISTS ONLY public.trunk_changes DROP CONSTRAINT IF EXISTS trunk_changes_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.tasks DROP CONSTRAINT IF EXISTS tasks_requirement_id_fkey;
ALTER TABLE IF EXISTS ONLY public.tasks DROP CONSTRAINT IF EXISTS tasks_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.task_fact_links DROP CONSTRAINT IF EXISTS task_fact_links_task_id_fkey;
ALTER TABLE IF EXISTS ONLY public.task_fact_links DROP CONSTRAINT IF EXISTS task_fact_links_fact_id_fkey;
ALTER TABLE IF EXISTS ONLY public.submissions DROP CONSTRAINT IF EXISTS submissions_task_id_fkey;
ALTER TABLE IF EXISTS ONLY public.submissions DROP CONSTRAINT IF EXISTS submissions_claim_id_fkey;
ALTER TABLE IF EXISTS ONLY public.submission_comments DROP CONSTRAINT IF EXISTS submission_comments_submission_id_fkey;
ALTER TABLE IF EXISTS ONLY public.reviews DROP CONSTRAINT IF EXISTS reviews_submission_id_fkey;
ALTER TABLE IF EXISTS ONLY public.requirements DROP CONSTRAINT IF EXISTS requirements_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.releases DROP CONSTRAINT IF EXISTS releases_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.questions DROP CONSTRAINT IF EXISTS questions_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.question_comments DROP CONSTRAINT IF EXISTS question_comments_question_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_role_capacities DROP CONSTRAINT IF EXISTS project_role_capacities_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_repositories DROP CONSTRAINT IF EXISTS project_repositories_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_memory_policy DROP CONSTRAINT IF EXISTS project_memory_policy_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_members DROP CONSTRAINT IF EXISTS project_members_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_members DROP CONSTRAINT IF EXISTS project_members_actor_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_initiations DROP CONSTRAINT IF EXISTS project_initiations_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_data_sources DROP CONSTRAINT IF EXISTS project_data_sources_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_data_endpoints DROP CONSTRAINT IF EXISTS project_data_endpoints_source_id_fkey;
ALTER TABLE IF EXISTS ONLY public.project_data_endpoints DROP CONSTRAINT IF EXISTS project_data_endpoints_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_actor_id_fkey;
ALTER TABLE IF EXISTS ONLY public.notification_prefs DROP CONSTRAINT IF EXISTS notification_prefs_actor_id_fkey;
ALTER TABLE IF EXISTS ONLY public.materials DROP CONSTRAINT IF EXISTS materials_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.material_extractions DROP CONSTRAINT IF EXISTS material_extractions_material_id_fkey;
ALTER TABLE IF EXISTS ONLY public.llm_model_grants DROP CONSTRAINT IF EXISTS llm_model_grants_model_id_fkey;
ALTER TABLE IF EXISTS ONLY public.llm_model_grants DROP CONSTRAINT IF EXISTS llm_model_grants_actor_id_fkey;
ALTER TABLE IF EXISTS ONLY public.judgment_points DROP CONSTRAINT IF EXISTS judgment_points_requirement_id_fkey;
ALTER TABLE IF EXISTS ONLY public.incidents DROP CONSTRAINT IF EXISTS incidents_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.impact_items DROP CONSTRAINT IF EXISTS impact_items_change_id_fkey;
ALTER TABLE IF EXISTS ONLY public.external_facts DROP CONSTRAINT IF EXISTS external_facts_repository_id_fkey;
ALTER TABLE IF EXISTS ONLY public.external_facts DROP CONSTRAINT IF EXISTS external_facts_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.events DROP CONSTRAINT IF EXISTS events_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.diagrams DROP CONSTRAINT IF EXISTS diagrams_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.diagrams DROP CONSTRAINT IF EXISTS diagrams_parent_diagram_id_fkey;
ALTER TABLE IF EXISTS ONLY public.delegations DROP CONSTRAINT IF EXISTS delegations_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.delegations DROP CONSTRAINT IF EXISTS delegations_on_behalf_of_fkey;
ALTER TABLE IF EXISTS ONLY public.delegations DROP CONSTRAINT IF EXISTS delegations_agent_actor_id_fkey;
ALTER TABLE IF EXISTS ONLY public.definition_events DROP CONSTRAINT IF EXISTS definition_events_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.decisions DROP CONSTRAINT IF EXISTS decisions_requirement_id_fkey;
ALTER TABLE IF EXISTS ONLY public.convention_packs DROP CONSTRAINT IF EXISTS convention_packs_supersedes_fkey;
ALTER TABLE IF EXISTS ONLY public.convention_packs DROP CONSTRAINT IF EXISTS convention_packs_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.convention_packs DROP CONSTRAINT IF EXISTS convention_packs_imported_from_fkey;
ALTER TABLE IF EXISTS ONLY public.claims DROP CONSTRAINT IF EXISTS claims_task_id_fkey;
ALTER TABLE IF EXISTS ONLY public.assessments DROP CONSTRAINT IF EXISTS assessments_requirement_id_fkey;
ALTER TABLE IF EXISTS ONLY public.artifacts DROP CONSTRAINT IF EXISTS artifacts_supersedes_fkey;
ALTER TABLE IF EXISTS ONLY public.artifacts DROP CONSTRAINT IF EXISTS artifacts_source_task_id_fkey;
ALTER TABLE IF EXISTS ONLY public.artifacts DROP CONSTRAINT IF EXISTS artifacts_source_submission_id_fkey;
ALTER TABLE IF EXISTS ONLY public.artifacts DROP CONSTRAINT IF EXISTS artifacts_project_id_fkey;
ALTER TABLE IF EXISTS ONLY public.actor_ips DROP CONSTRAINT IF EXISTS actor_ips_actor_id_fkey;
ALTER TABLE IF EXISTS ONLY public.actor_credentials DROP CONSTRAINT IF EXISTS actor_credentials_actor_id_fkey;
ALTER TABLE IF EXISTS ONLY public.actor_capabilities DROP CONSTRAINT IF EXISTS actor_capabilities_actor_id_fkey;
DROP INDEX IF EXISTS public.uq_releases_project_version;
DROP INDEX IF EXISTS public.uq_project_repositories_url;
DROP INDEX IF EXISTS public.uq_project_data_sources_name;
DROP INDEX IF EXISTS public.uq_project_data_endpoints_name;
DROP INDEX IF EXISTS public.uq_claims_active_owner;
DROP INDEX IF EXISTS public.uq_actors_username;
DROP INDEX IF EXISTS public.idx_workflow_templates_project_status;
DROP INDEX IF EXISTS public.idx_workflow_templates_kind_status;
DROP INDEX IF EXISTS public.idx_trunk_items_status;
DROP INDEX IF EXISTS public.idx_trunk_items_scope;
DROP INDEX IF EXISTS public.idx_trunk_items_project_status;
DROP INDEX IF EXISTS public.idx_trunk_items_project;
DROP INDEX IF EXISTS public.idx_trunk_changes_status;
DROP INDEX IF EXISTS public.idx_trunk_changes_project;
DROP INDEX IF EXISTS public.idx_tasks_status;
DROP INDEX IF EXISTS public.idx_tasks_requirement;
DROP INDEX IF EXISTS public.idx_tasks_project;
DROP INDEX IF EXISTS public.idx_tasks_assignee;
DROP INDEX IF EXISTS public.idx_task_fact_links_fact;
DROP INDEX IF EXISTS public.idx_submissions_task;
DROP INDEX IF EXISTS public.idx_submissions_claim;
DROP INDEX IF EXISTS public.idx_submission_comments_submission;
DROP INDEX IF EXISTS public.idx_reviews_submission;
DROP INDEX IF EXISTS public.idx_requirements_status;
DROP INDEX IF EXISTS public.idx_requirements_project;
DROP INDEX IF EXISTS public.idx_releases_project;
DROP INDEX IF EXISTS public.idx_questions_project;
DROP INDEX IF EXISTS public.idx_question_comments_question;
DROP INDEX IF EXISTS public.idx_projects_status;
DROP INDEX IF EXISTS public.idx_project_repositories_project;
DROP INDEX IF EXISTS public.idx_project_data_sources_project;
DROP INDEX IF EXISTS public.idx_project_data_endpoints_source;
DROP INDEX IF EXISTS public.idx_outbox_delivered;
DROP INDEX IF EXISTS public.idx_outbox_available;
DROP INDEX IF EXISTS public.idx_notifications_created;
DROP INDEX IF EXISTS public.idx_notifications_actor_read;
DROP INDEX IF EXISTS public.idx_members_project;
DROP INDEX IF EXISTS public.idx_materials_project;
DROP INDEX IF EXISTS public.idx_materials_kind;
DROP INDEX IF EXISTS public.idx_llm_usage_ip;
DROP INDEX IF EXISTS public.idx_llm_usage_actor;
DROP INDEX IF EXISTS public.idx_llm_models_default;
DROP INDEX IF EXISTS public.idx_llm_grants_actor;
DROP INDEX IF EXISTS public.idx_judgment_points_requirement;
DROP INDEX IF EXISTS public.idx_initiations_project;
DROP INDEX IF EXISTS public.idx_incidents_status;
DROP INDEX IF EXISTS public.idx_incidents_severity;
DROP INDEX IF EXISTS public.idx_incidents_project;
DROP INDEX IF EXISTS public.idx_impact_items_source;
DROP INDEX IF EXISTS public.idx_impact_items_change;
DROP INDEX IF EXISTS public.idx_impact_items_assessment;
DROP INDEX IF EXISTS public.idx_feedback_items_status;
DROP INDEX IF EXISTS public.idx_feedback_items_project;
DROP INDEX IF EXISTS public.idx_feedback_items_kind;
DROP INDEX IF EXISTS public.idx_feedback_items_created;
DROP INDEX IF EXISTS public.idx_extractions_material;
DROP INDEX IF EXISTS public.idx_extractions_kind_status;
DROP INDEX IF EXISTS public.idx_external_facts_repo;
DROP INDEX IF EXISTS public.idx_external_facts_project;
DROP INDEX IF EXISTS public.idx_external_facts_kind;
DROP INDEX IF EXISTS public.idx_events_type;
DROP INDEX IF EXISTS public.idx_events_project;
DROP INDEX IF EXISTS public.idx_events_object;
DROP INDEX IF EXISTS public.idx_diagrams_project;
DROP INDEX IF EXISTS public.idx_diagrams_parent;
DROP INDEX IF EXISTS public.idx_delegations_project;
DROP INDEX IF EXISTS public.idx_delegations_agent;
DROP INDEX IF EXISTS public.idx_definition_events_project;
DROP INDEX IF EXISTS public.idx_definition_events_object;
DROP INDEX IF EXISTS public.idx_decisions_requirement;
DROP INDEX IF EXISTS public.idx_credentials_actor;
DROP INDEX IF EXISTS public.idx_convention_packs_scope_status;
DROP INDEX IF EXISTS public.idx_convention_packs_project_status;
DROP INDEX IF EXISTS public.idx_command_ledger_created;
DROP INDEX IF EXISTS public.idx_claims_task;
DROP INDEX IF EXISTS public.idx_claims_status;
DROP INDEX IF EXISTS public.idx_capabilities_key;
DROP INDEX IF EXISTS public.idx_assessments_requirement;
DROP INDEX IF EXISTS public.idx_artifacts_project_type_status;
DROP INDEX IF EXISTS public.idx_artifacts_project_name_version;
DROP INDEX IF EXISTS public.idx_ai_suggestions_requirement;
DROP INDEX IF EXISTS public.idx_ai_suggestions_project;
DROP INDEX IF EXISTS public.idx_ai_suggestions_change;
DROP INDEX IF EXISTS public.idx_actors_type_status;
DROP INDEX IF EXISTS public.idx_actor_ips_actor;
ALTER TABLE IF EXISTS ONLY public.workflow_templates DROP CONSTRAINT IF EXISTS workflow_templates_pkey;
ALTER TABLE IF EXISTS ONLY public.trunk_items DROP CONSTRAINT IF EXISTS trunk_items_pkey;
ALTER TABLE IF EXISTS ONLY public.trunk_changes DROP CONSTRAINT IF EXISTS trunk_changes_pkey;
ALTER TABLE IF EXISTS ONLY public.tasks DROP CONSTRAINT IF EXISTS tasks_pkey;
ALTER TABLE IF EXISTS ONLY public.task_fact_links DROP CONSTRAINT IF EXISTS task_fact_links_pkey;
ALTER TABLE IF EXISTS ONLY public.submissions DROP CONSTRAINT IF EXISTS submissions_pkey;
ALTER TABLE IF EXISTS ONLY public.submission_comments DROP CONSTRAINT IF EXISTS submission_comments_pkey;
ALTER TABLE IF EXISTS ONLY public.settings DROP CONSTRAINT IF EXISTS settings_pkey;
ALTER TABLE IF EXISTS ONLY public.reviews DROP CONSTRAINT IF EXISTS reviews_pkey;
ALTER TABLE IF EXISTS ONLY public.requirements DROP CONSTRAINT IF EXISTS requirements_pkey;
ALTER TABLE IF EXISTS ONLY public.releases DROP CONSTRAINT IF EXISTS releases_pkey;
ALTER TABLE IF EXISTS ONLY public.questions DROP CONSTRAINT IF EXISTS questions_pkey;
ALTER TABLE IF EXISTS ONLY public.question_comments DROP CONSTRAINT IF EXISTS question_comments_pkey;
ALTER TABLE IF EXISTS ONLY public.projects DROP CONSTRAINT IF EXISTS projects_pkey;
ALTER TABLE IF EXISTS ONLY public.project_role_capacities DROP CONSTRAINT IF EXISTS project_role_capacities_pkey;
ALTER TABLE IF EXISTS ONLY public.project_repositories DROP CONSTRAINT IF EXISTS project_repositories_pkey;
ALTER TABLE IF EXISTS ONLY public.project_memory_policy DROP CONSTRAINT IF EXISTS project_memory_policy_pkey;
ALTER TABLE IF EXISTS ONLY public.project_members DROP CONSTRAINT IF EXISTS project_members_pkey;
ALTER TABLE IF EXISTS ONLY public.project_initiations DROP CONSTRAINT IF EXISTS project_initiations_pkey;
ALTER TABLE IF EXISTS ONLY public.project_data_sources DROP CONSTRAINT IF EXISTS project_data_sources_pkey;
ALTER TABLE IF EXISTS ONLY public.project_data_endpoints DROP CONSTRAINT IF EXISTS project_data_endpoints_pkey;
ALTER TABLE IF EXISTS ONLY public.outbox_subscriptions DROP CONSTRAINT IF EXISTS outbox_subscriptions_pkey;
ALTER TABLE IF EXISTS ONLY public.outbox DROP CONSTRAINT IF EXISTS outbox_pkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_pkey;
ALTER TABLE IF EXISTS ONLY public.notifications DROP CONSTRAINT IF EXISTS notifications_dedupe_key_key;
ALTER TABLE IF EXISTS ONLY public.notification_prefs DROP CONSTRAINT IF EXISTS notification_prefs_pkey;
ALTER TABLE IF EXISTS ONLY public.materials DROP CONSTRAINT IF EXISTS materials_pkey;
ALTER TABLE IF EXISTS ONLY public.material_extractions DROP CONSTRAINT IF EXISTS material_extractions_pkey;
ALTER TABLE IF EXISTS ONLY public.llm_usage_logs DROP CONSTRAINT IF EXISTS llm_usage_logs_pkey;
ALTER TABLE IF EXISTS ONLY public.llm_models DROP CONSTRAINT IF EXISTS llm_models_pkey;
ALTER TABLE IF EXISTS ONLY public.llm_model_grants DROP CONSTRAINT IF EXISTS llm_model_grants_pkey;
ALTER TABLE IF EXISTS ONLY public.llm_model_grants DROP CONSTRAINT IF EXISTS llm_model_grants_model_id_actor_id_key;
ALTER TABLE IF EXISTS ONLY public.judgment_points DROP CONSTRAINT IF EXISTS judgment_points_pkey;
ALTER TABLE IF EXISTS ONLY public.incidents DROP CONSTRAINT IF EXISTS incidents_pkey;
ALTER TABLE IF EXISTS ONLY public.impact_items DROP CONSTRAINT IF EXISTS impact_items_pkey;
ALTER TABLE IF EXISTS ONLY public.feedback_items DROP CONSTRAINT IF EXISTS feedback_items_pkey;
ALTER TABLE IF EXISTS ONLY public.external_facts DROP CONSTRAINT IF EXISTS external_facts_pkey;
ALTER TABLE IF EXISTS ONLY public.external_facts DROP CONSTRAINT IF EXISTS external_facts_dedupe_key_key;
ALTER TABLE IF EXISTS ONLY public.events DROP CONSTRAINT IF EXISTS events_pkey;
ALTER TABLE IF EXISTS ONLY public.diagrams DROP CONSTRAINT IF EXISTS diagrams_pkey;
ALTER TABLE IF EXISTS ONLY public.delegations DROP CONSTRAINT IF EXISTS delegations_pkey;
ALTER TABLE IF EXISTS ONLY public.definition_events DROP CONSTRAINT IF EXISTS definition_events_pkey;
ALTER TABLE IF EXISTS ONLY public.decisions DROP CONSTRAINT IF EXISTS decisions_pkey;
ALTER TABLE IF EXISTS ONLY public.convention_packs DROP CONSTRAINT IF EXISTS convention_packs_pkey;
ALTER TABLE IF EXISTS ONLY public.command_ledger DROP CONSTRAINT IF EXISTS command_ledger_pkey;
ALTER TABLE IF EXISTS ONLY public.claims DROP CONSTRAINT IF EXISTS claims_pkey;
ALTER TABLE IF EXISTS ONLY public.assessments DROP CONSTRAINT IF EXISTS assessments_pkey;
ALTER TABLE IF EXISTS ONLY public.artifacts DROP CONSTRAINT IF EXISTS artifacts_pkey;
ALTER TABLE IF EXISTS ONLY public.ai_suggestions DROP CONSTRAINT IF EXISTS ai_suggestions_pkey;
ALTER TABLE IF EXISTS ONLY public.actors DROP CONSTRAINT IF EXISTS actors_pkey;
ALTER TABLE IF EXISTS ONLY public.actor_ips DROP CONSTRAINT IF EXISTS actor_ips_pkey;
ALTER TABLE IF EXISTS ONLY public.actor_ips DROP CONSTRAINT IF EXISTS actor_ips_actor_id_ip_key;
ALTER TABLE IF EXISTS ONLY public.actor_credentials DROP CONSTRAINT IF EXISTS actor_credentials_token_hash_key;
ALTER TABLE IF EXISTS ONLY public.actor_credentials DROP CONSTRAINT IF EXISTS actor_credentials_pkey;
ALTER TABLE IF EXISTS ONLY public.actor_capabilities DROP CONSTRAINT IF EXISTS actor_capabilities_pkey;
DROP TABLE IF EXISTS public.workflow_templates;
DROP TABLE IF EXISTS public.trunk_items;
DROP TABLE IF EXISTS public.trunk_changes;
DROP TABLE IF EXISTS public.tasks;
DROP TABLE IF EXISTS public.task_fact_links;
DROP TABLE IF EXISTS public.submissions;
DROP TABLE IF EXISTS public.submission_comments;
DROP TABLE IF EXISTS public.settings;
DROP TABLE IF EXISTS public.reviews;
DROP TABLE IF EXISTS public.requirements;
DROP TABLE IF EXISTS public.releases;
DROP TABLE IF EXISTS public.questions;
DROP TABLE IF EXISTS public.question_comments;
DROP TABLE IF EXISTS public.projects;
DROP TABLE IF EXISTS public.project_role_capacities;
DROP TABLE IF EXISTS public.project_repositories;
DROP TABLE IF EXISTS public.project_memory_policy;
DROP TABLE IF EXISTS public.project_members;
DROP TABLE IF EXISTS public.project_initiations;
DROP TABLE IF EXISTS public.project_data_sources;
DROP TABLE IF EXISTS public.project_data_endpoints;
DROP TABLE IF EXISTS public.outbox_subscriptions;
DROP TABLE IF EXISTS public.outbox;
DROP TABLE IF EXISTS public.notifications;
DROP TABLE IF EXISTS public.notification_prefs;
DROP TABLE IF EXISTS public.materials;
DROP TABLE IF EXISTS public.material_extractions;
DROP TABLE IF EXISTS public.llm_usage_logs;
DROP TABLE IF EXISTS public.llm_models;
DROP TABLE IF EXISTS public.llm_model_grants;
DROP TABLE IF EXISTS public.judgment_points;
DROP TABLE IF EXISTS public.incidents;
DROP TABLE IF EXISTS public.impact_items;
DROP TABLE IF EXISTS public.feedback_items;
DROP TABLE IF EXISTS public.external_facts;
DROP TABLE IF EXISTS public.events;
DROP TABLE IF EXISTS public.diagrams;
DROP TABLE IF EXISTS public.delegations;
DROP TABLE IF EXISTS public.definition_events;
DROP TABLE IF EXISTS public.decisions;
DROP TABLE IF EXISTS public.convention_packs;
DROP TABLE IF EXISTS public.command_ledger;
DROP TABLE IF EXISTS public.claims;
DROP TABLE IF EXISTS public.assessments;
DROP TABLE IF EXISTS public.artifacts;
DROP TABLE IF EXISTS public.ai_suggestions;
DROP TABLE IF EXISTS public.actors;
DROP TABLE IF EXISTS public.actor_ips;
DROP TABLE IF EXISTS public.actor_credentials;
DROP TABLE IF EXISTS public.actor_capabilities;
-- *not* dropping schema, since initdb creates it
--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

-- *not* creating schema, since initdb creates it


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS '';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: actor_capabilities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.actor_capabilities (
    actor_id text NOT NULL,
    capability_key text NOT NULL,
    level text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT actor_capabilities_level_check CHECK ((level = ANY (ARRAY['basic'::text, 'standard'::text, 'expert'::text])))
);


--
-- Name: actor_credentials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.actor_credentials (
    credential_id text NOT NULL,
    actor_id text NOT NULL,
    token_hash text NOT NULL,
    token_plain text,
    label text,
    expires_at text,
    revoked_at text,
    last_used_at text,
    created_at text NOT NULL
);


--
-- Name: actor_ips; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.actor_ips (
    ip_id text NOT NULL,
    actor_id text NOT NULL,
    ip text NOT NULL,
    label text,
    created_at text NOT NULL
);


--
-- Name: actors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.actors (
    actor_id text NOT NULL,
    type text NOT NULL,
    display_name text NOT NULL,
    username text,
    password_hash text,
    org text,
    status text DEFAULT 'active'::text NOT NULL,
    is_admin boolean DEFAULT false NOT NULL,
    created_at text NOT NULL,
    created_by text,
    CONSTRAINT actors_status_check CHECK ((status = ANY (ARRAY['active'::text, 'disabled'::text]))),
    CONSTRAINT actors_type_check CHECK ((type = ANY (ARRAY['human'::text, 'agent'::text, 'service'::text])))
);


--
-- Name: ai_suggestions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_suggestions (
    suggestion_id text NOT NULL,
    project_id text NOT NULL,
    requirement_id text,
    change_id text,
    kind text NOT NULL,
    payload text NOT NULL,
    raw_response text,
    model text,
    created_at text NOT NULL,
    CONSTRAINT ai_suggestions_kind_check CHECK ((kind = ANY (ARRAY['assessment'::text, 'task_plan'::text, 'impact'::text, 'contract_orchestration'::text, 'judgment_split'::text, 'memory_brief'::text, 'memory_lookup'::text, 'memory_chat'::text, 'agent_draft'::text])))
);


--
-- Name: artifacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.artifacts (
    artifact_id text NOT NULL,
    project_id text NOT NULL,
    type text NOT NULL,
    name text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    content text NOT NULL,
    digest text NOT NULL,
    source_task_id text,
    source_submission_id text,
    created_by text NOT NULL,
    created_at text NOT NULL,
    published_by text,
    published_at text,
    supersedes text,
    published_actor_type text,
    CONSTRAINT artifacts_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text, 'superseded'::text, 'retired'::text]))),
    CONSTRAINT artifacts_type_check CHECK ((type = ANY (ARRAY['api_contract'::text, 'api_document'::text, 'mock_definition'::text, 'document'::text, 'schema'::text, 'test_report'::text]))),
    CONSTRAINT artifacts_version_check CHECK ((version > 0))
);


--
-- Name: assessments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assessments (
    assessment_id text NOT NULL,
    requirement_id text NOT NULL,
    assessed_level text,
    related_item_ids text DEFAULT '[]'::text NOT NULL,
    impact_summary text,
    uncertainties text DEFAULT '[]'::text NOT NULL,
    proposed_action text,
    assessor_type text,
    assessor_id text,
    kind_confirmed text,
    impact_modules text DEFAULT '[]'::text NOT NULL,
    options text DEFAULT '[]'::text NOT NULL,
    risks text DEFAULT '[]'::text NOT NULL,
    confidence text,
    needs_people text DEFAULT '[]'::text NOT NULL,
    created_at text NOT NULL,
    source_refs text DEFAULT '[]'::text NOT NULL,
    CONSTRAINT assessments_assessor_type_check CHECK ((assessor_type = ANY (ARRAY['AI'::text, 'human'::text, 'rule'::text]))),
    CONSTRAINT assessments_confidence_check CHECK ((confidence = ANY (ARRAY['high'::text, 'medium'::text, 'low'::text]))),
    CONSTRAINT assessments_proposed_action_check CHECK ((proposed_action = ANY (ARRAY['accept'::text, 'relevel'::text, 'ask'::text, 'reject'::text, 'investigate'::text])))
);


--
-- Name: claims; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.claims (
    claim_id text NOT NULL,
    task_id text NOT NULL,
    worker_id text,
    actor_id text,
    role text DEFAULT 'owner'::text NOT NULL,
    claimed_at text NOT NULL,
    heartbeat_at text,
    lease_expires_at text,
    fencing_token integer DEFAULT 0 NOT NULL,
    attempt_no integer DEFAULT 1 NOT NULL,
    released_at text,
    released_reason text,
    status text DEFAULT 'active'::text NOT NULL,
    created_at text NOT NULL,
    CONSTRAINT claims_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'collaborator'::text]))),
    CONSTRAINT claims_status_check CHECK ((status = ANY (ARRAY['active'::text, 'released'::text, 'completed'::text, 'expired'::text])))
);


--
-- Name: command_ledger; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.command_ledger (
    command_id text NOT NULL,
    actor_id text DEFAULT 'legacy'::text NOT NULL,
    method text NOT NULL,
    path text NOT NULL,
    payload_digest text NOT NULL,
    status_code integer NOT NULL,
    response_body text NOT NULL,
    content_type text DEFAULT 'application/json; charset=utf-8'::text NOT NULL,
    response_headers text DEFAULT '{}'::text NOT NULL,
    replay_count integer DEFAULT 0 NOT NULL,
    created_at text NOT NULL
);


--
-- Name: convention_packs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.convention_packs (
    pack_id text NOT NULL,
    name text NOT NULL,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    scope text NOT NULL,
    project_id text,
    rules text DEFAULT '[]'::text NOT NULL,
    created_by text,
    created_at text NOT NULL,
    activated_at text,
    supersedes text,
    imported_from text,
    activated_actor_type text,
    CONSTRAINT convention_packs_scope_check CHECK ((scope = ANY (ARRAY['team'::text, 'project'::text]))),
    CONSTRAINT convention_packs_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'superseded'::text, 'retired'::text]))),
    CONSTRAINT convention_packs_version_check CHECK ((version > 0))
);


--
-- Name: decisions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.decisions (
    decision_id text NOT NULL,
    requirement_id text NOT NULL,
    conclusion text NOT NULL,
    final_level text,
    reason text,
    confirmed_by text,
    confirmed_at text,
    policy_ref text,
    assessment_ref text,
    created_at text NOT NULL,
    confirmed_actor_type text,
    CONSTRAINT decisions_conclusion_check CHECK ((conclusion = ANY (ARRAY['accepted'::text, 'relevelled'::text, 'needs_info'::text, 'rejected'::text, 'deferred'::text])))
);


--
-- Name: definition_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.definition_events (
    event_id text NOT NULL,
    project_id text,
    object_type text NOT NULL,
    object_id text NOT NULL,
    event_type text NOT NULL,
    actor text NOT NULL,
    reason text NOT NULL,
    refs text DEFAULT '[]'::text NOT NULL,
    occurred_at text NOT NULL,
    created_at text NOT NULL,
    CONSTRAINT definition_events_object_type_check CHECK ((object_type = ANY (ARRAY['convention_pack'::text, 'workflow_template'::text, 'actor'::text, 'credential'::text, 'delegation'::text, 'project_member'::text])))
);


--
-- Name: delegations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.delegations (
    delegation_id text NOT NULL,
    agent_actor_id text NOT NULL,
    on_behalf_of text NOT NULL,
    project_id text,
    allowed_actions text DEFAULT '[]'::text NOT NULL,
    valid_from text NOT NULL,
    valid_until text NOT NULL,
    revoked_at text,
    created_by text,
    created_at text NOT NULL
);


--
-- Name: diagrams; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.diagrams (
    diagram_id text NOT NULL,
    project_id text NOT NULL,
    name text NOT NULL,
    kind text DEFAULT 'main'::text NOT NULL,
    parent_diagram_id text,
    parent_node_id text,
    graph text DEFAULT '{"nodes":[],"edges":[]}'::text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    created_by text,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT diagrams_kind_check CHECK ((kind = ANY (ARRAY['main'::text, 'sub'::text]))),
    CONSTRAINT diagrams_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'archived'::text])))
);


--
-- Name: events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.events (
    event_id text NOT NULL,
    project_id text NOT NULL,
    object_type text,
    object_id text,
    event_type text NOT NULL,
    actor text,
    occurred_at text NOT NULL,
    recorded_at text NOT NULL,
    reason text,
    refs text DEFAULT '[]'::text NOT NULL,
    created_at text NOT NULL
);


--
-- Name: external_facts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.external_facts (
    fact_id text NOT NULL,
    project_id text NOT NULL,
    repository_id text,
    source text NOT NULL,
    kind text NOT NULL,
    external_id text NOT NULL,
    payload text NOT NULL,
    received_at text NOT NULL,
    actor_id text,
    dedupe_key text NOT NULL,
    created_at text NOT NULL,
    CONSTRAINT external_facts_kind_check CHECK ((kind = ANY (ARRAY['commit'::text, 'build'::text, 'test_run'::text, 'issue'::text, 'message'::text]))),
    CONSTRAINT external_facts_source_check CHECK ((source = ANY (ARRAY['git'::text, 'ci'::text, 'issue'::text, 'chat'::text, 'other'::text])))
);


--
-- Name: feedback_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.feedback_items (
    feedback_id text NOT NULL,
    project_id text,
    actor_id text,
    kind text NOT NULL,
    title text NOT NULL,
    body text,
    expected text,
    actual text,
    steps text,
    page_url text,
    browser text,
    app_version text,
    severity text DEFAULT 'normal'::text NOT NULL,
    status text DEFAULT 'new'::text NOT NULL,
    source text DEFAULT 'web'::text NOT NULL,
    tags text DEFAULT '[]'::text NOT NULL,
    attachments text DEFAULT '[]'::text NOT NULL,
    linked_requirement_id text,
    linked_task_id text,
    resolution_note text,
    triaged_by text,
    triaged_at text,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT feedback_items_kind_check CHECK ((kind = ANY (ARRAY['bug'::text, 'feature'::text, 'improvement'::text, 'question'::text, 'praise'::text]))),
    CONSTRAINT feedback_items_severity_check CHECK ((severity = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'critical'::text]))),
    CONSTRAINT feedback_items_source_check CHECK ((source = ANY (ARRAY['web'::text, 'cli'::text, 'mcp'::text, 'api'::text]))),
    CONSTRAINT feedback_items_status_check CHECK ((status = ANY (ARRAY['new'::text, 'triaged'::text, 'accepted'::text, 'rejected'::text, 'duplicate'::text, 'implemented'::text, 'closed'::text])))
);


--
-- Name: impact_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.impact_items (
    impact_item_id text NOT NULL,
    change_id text,
    source_type text DEFAULT 'trunk_change'::text NOT NULL,
    source_id text,
    target_type text NOT NULL,
    target_id text,
    assessment_status text DEFAULT 'to_check'::text NOT NULL,
    resolution text DEFAULT 'pending'::text NOT NULL,
    reason text,
    owner_id text,
    owner_source text,
    updated_at text NOT NULL,
    created_at text NOT NULL,
    CONSTRAINT impact_items_assessment_status_check CHECK ((assessment_status = ANY (ARRAY['to_check'::text, 'affected'::text, 'not_affected'::text]))),
    CONSTRAINT impact_items_resolution_check CHECK ((resolution = ANY (ARRAY['continue'::text, 'adjust'::text, 'revalidate'::text, 'obsolete'::text, 'pending'::text]))),
    CONSTRAINT impact_items_source_type_check CHECK ((source_type = ANY (ARRAY['trunk_change'::text, 'artifact'::text]))),
    CONSTRAINT impact_items_target_type_check CHECK ((target_type = ANY (ARRAY['task'::text, 'submission'::text, 'document'::text, 'test'::text, 'other'::text])))
);


--
-- Name: incidents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.incidents (
    incident_id text NOT NULL,
    project_id text NOT NULL,
    title text NOT NULL,
    severity text DEFAULT 'minor'::text NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    impact text,
    root_cause text,
    mitigation text,
    timeline text DEFAULT '[]'::text NOT NULL,
    related_task_ids text DEFAULT '[]'::text NOT NULL,
    related_requirement_id text,
    reported_by text,
    reported_at text,
    resolved_at text,
    resolved_by text,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT incidents_severity_check CHECK ((severity = ANY (ARRAY['critical'::text, 'major'::text, 'minor'::text, 'trivial'::text]))),
    CONSTRAINT incidents_status_check CHECK ((status = ANY (ARRAY['open'::text, 'investigating'::text, 'mitigated'::text, 'resolved'::text, 'closed'::text])))
);


--
-- Name: judgment_points; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.judgment_points (
    judgment_id text NOT NULL,
    requirement_id text NOT NULL,
    text text NOT NULL,
    verdict text DEFAULT 'undecided'::text NOT NULL,
    reason text,
    judged_by text,
    judged_at text,
    order_index integer DEFAULT 0 NOT NULL,
    created_by text,
    created_at text NOT NULL,
    CONSTRAINT judgment_points_verdict_check CHECK ((verdict = ANY (ARRAY['reasonable'::text, 'unreasonable'::text, 'undecided'::text])))
);


--
-- Name: llm_model_grants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.llm_model_grants (
    grant_id text NOT NULL,
    model_id text NOT NULL,
    actor_id text NOT NULL,
    granted_at text NOT NULL,
    granted_by text
);


--
-- Name: llm_models; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.llm_models (
    model_id text NOT NULL,
    name text NOT NULL,
    provider text DEFAULT 'other'::text NOT NULL,
    base_url text NOT NULL,
    api_key text,
    model text NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT llm_models_provider_check CHECK ((provider = ANY (ARRAY['openai'::text, 'deepseek'::text, 'anthropic'::text, 'ollama'::text, 'other'::text]))),
    CONSTRAINT llm_models_status_check CHECK ((status = ANY (ARRAY['active'::text, 'disabled'::text])))
);


--
-- Name: llm_usage_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.llm_usage_logs (
    log_id text NOT NULL,
    actor_id text,
    model_id text,
    model text,
    ip text,
    prompt_tokens integer DEFAULT 0 NOT NULL,
    completion_tokens integer DEFAULT 0 NOT NULL,
    latency_ms integer,
    status text DEFAULT 'ok'::text NOT NULL,
    created_at text NOT NULL
);


--
-- Name: material_extractions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.material_extractions (
    extraction_id text NOT NULL,
    material_id text NOT NULL,
    kind text NOT NULL,
    payload text NOT NULL,
    raw_response text,
    model text,
    status text DEFAULT 'draft'::text NOT NULL,
    accepted_ref text,
    created_by text NOT NULL,
    created_at text NOT NULL,
    accepted_at text,
    CONSTRAINT material_extractions_kind_check CHECK ((kind = ANY (ARRAY['requirement'::text, 'convention'::text, 'decision'::text]))),
    CONSTRAINT material_extractions_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'accepted'::text, 'rejected'::text])))
);


--
-- Name: materials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.materials (
    material_id text NOT NULL,
    project_id text NOT NULL,
    title text NOT NULL,
    kind text NOT NULL,
    content text NOT NULL,
    source_ref text,
    created_by text NOT NULL,
    created_at text NOT NULL,
    CONSTRAINT materials_kind_check CHECK ((kind = ANY (ARRAY['meeting'::text, 'design'::text, 'chat'::text, 'doc'::text, 'other'::text])))
);


--
-- Name: notification_prefs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification_prefs (
    actor_id text NOT NULL,
    kind text NOT NULL,
    enabled boolean DEFAULT true NOT NULL
);


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    notification_id text NOT NULL,
    actor_id text NOT NULL,
    project_id text,
    kind text NOT NULL,
    title text NOT NULL,
    body text,
    ref_type text,
    ref_id text,
    dedupe_key text NOT NULL,
    created_at text NOT NULL,
    read_at text,
    CONSTRAINT notifications_kind_check CHECK ((kind = ANY (ARRAY['task_available'::text, 'review_requested'::text, 'decision_required'::text, 'impact_to_check'::text, 'lease_expiring'::text, 'system'::text])))
);


--
-- Name: outbox; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outbox (
    event_id text NOT NULL,
    topic text NOT NULL,
    payload text NOT NULL,
    created_at text NOT NULL,
    available_at text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    last_error text,
    delivered_at text
);


--
-- Name: outbox_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.outbox_subscriptions (
    subscription_id text NOT NULL,
    url text NOT NULL,
    topics text DEFAULT '[]'::text NOT NULL,
    secret text,
    created_at text NOT NULL,
    disabled_at text
);


--
-- Name: project_data_endpoints; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_data_endpoints (
    endpoint_id text NOT NULL,
    source_id text NOT NULL,
    project_id text NOT NULL,
    name text NOT NULL,
    method text DEFAULT 'GET'::text NOT NULL,
    path text NOT NULL,
    summary text,
    param_schema text DEFAULT '{}'::text NOT NULL,
    result_hint text,
    enabled boolean DEFAULT true NOT NULL,
    created_at text NOT NULL,
    CONSTRAINT project_data_endpoints_method_check CHECK ((method = ANY (ARRAY['GET'::text, 'POST'::text])))
);


--
-- Name: project_data_sources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_data_sources (
    source_id text NOT NULL,
    project_id text NOT NULL,
    name text NOT NULL,
    kind text DEFAULT 'http'::text NOT NULL,
    base_url text NOT NULL,
    auth_mode text DEFAULT 'none'::text NOT NULL,
    auth_config text DEFAULT '{}'::text NOT NULL,
    description text,
    enabled boolean DEFAULT true NOT NULL,
    created_by text,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT project_data_sources_auth_mode_check CHECK ((auth_mode = ANY (ARRAY['none'::text, 'bearer'::text, 'header'::text]))),
    CONSTRAINT project_data_sources_kind_check CHECK ((kind = ANY (ARRAY['http'::text, 'sqlite'::text, 'mysql'::text, 'sqlserver'::text, 'dm'::text])))
);


--
-- Name: project_initiations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_initiations (
    initiation_id text NOT NULL,
    project_id text NOT NULL,
    background text,
    goals text DEFAULT '[]'::text NOT NULL,
    non_goals text DEFAULT '[]'::text NOT NULL,
    stakeholders text DEFAULT '[]'::text NOT NULL,
    scope_summary text,
    constraints text DEFAULT '[]'::text NOT NULL,
    success_criteria text DEFAULT '[]'::text NOT NULL,
    domain_notes text,
    status text DEFAULT 'draft'::text NOT NULL,
    source_refs text DEFAULT '[]'::text NOT NULL,
    created_at text NOT NULL,
    created_by text,
    updated_at text NOT NULL,
    confirmed_at text,
    confirmed_by text,
    CONSTRAINT project_initiations_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'confirmed'::text, 'superseded'::text, 'dropped'::text])))
);


--
-- Name: project_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_members (
    project_id text NOT NULL,
    actor_id text NOT NULL,
    roles text DEFAULT '[]'::text NOT NULL,
    added_at text NOT NULL
);


--
-- Name: project_memory_policy; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_memory_policy (
    project_id text NOT NULL,
    layer_id text NOT NULL,
    retention text NOT NULL,
    archive_after_days integer,
    keep_count integer,
    note text,
    updated_by text,
    updated_at text NOT NULL
);


--
-- Name: project_repositories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_repositories (
    repository_id text NOT NULL,
    project_id text NOT NULL,
    name text NOT NULL,
    url text NOT NULL,
    provider text DEFAULT 'other'::text NOT NULL,
    default_branch text,
    status text DEFAULT 'active'::text NOT NULL,
    created_by text,
    created_at text NOT NULL,
    archived_at text,
    local_path text,
    last_head text,
    last_branch text,
    last_synced_at text,
    tracked_file_count integer,
    tree_digest text,
    CONSTRAINT project_repositories_provider_check CHECK ((provider = ANY (ARRAY['github'::text, 'gitlab'::text, 'gitee'::text, 'azure'::text, 'other'::text]))),
    CONSTRAINT project_repositories_status_check CHECK ((status = ANY (ARRAY['active'::text, 'archived'::text])))
);


--
-- Name: project_role_capacities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.project_role_capacities (
    project_id text NOT NULL,
    role text NOT NULL,
    capacity integer NOT NULL,
    updated_at text NOT NULL
);


--
-- Name: projects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.projects (
    project_id text NOT NULL,
    name text NOT NULL,
    purpose text,
    scope_summary text,
    status text DEFAULT 'active'::text NOT NULL,
    policy_ref text,
    review_sla_hours integer,
    assignment_sla_hours integer,
    workload_capacity integer,
    created_at text NOT NULL,
    created_by text,
    CONSTRAINT projects_status_check CHECK ((status = ANY (ARRAY['active'::text, 'paused'::text, 'archived'::text])))
);


--
-- Name: question_comments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.question_comments (
    comment_id text NOT NULL,
    question_id text NOT NULL,
    author text NOT NULL,
    text text NOT NULL,
    created_at text NOT NULL
);


--
-- Name: questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.questions (
    question_id text NOT NULL,
    project_id text NOT NULL,
    text text NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    raised_in text,
    participants text DEFAULT '[]'::text NOT NULL,
    asked_by text,
    answer text,
    answered_by text,
    answered_at text,
    drop_reason text,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT questions_raised_in_check CHECK ((raised_in = ANY (ARRAY['meeting'::text, 'im'::text, 'issue'::text, 'other'::text]))),
    CONSTRAINT questions_status_check CHECK ((status = ANY (ARRAY['open'::text, 'answered'::text, 'dropped'::text])))
);


--
-- Name: releases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.releases (
    release_id text NOT NULL,
    project_id text NOT NULL,
    version text NOT NULL,
    title text,
    status text DEFAULT 'planned'::text NOT NULL,
    release_notes text,
    environments text DEFAULT '[]'::text NOT NULL,
    changed_files text DEFAULT '[]'::text NOT NULL,
    related_task_ids text DEFAULT '[]'::text NOT NULL,
    artifact_refs text DEFAULT '[]'::text NOT NULL,
    released_at text,
    released_by text,
    rolled_back_at text,
    rollback_reason text,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT releases_status_check CHECK ((status = ANY (ARRAY['planned'::text, 'released'::text, 'rolled_back'::text, 'cancelled'::text])))
);


--
-- Name: requirements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.requirements (
    requirement_id text NOT NULL,
    project_id text NOT NULL,
    author text,
    source_ref text,
    raw_text text NOT NULL,
    kind text DEFAULT 'other'::text NOT NULL,
    attachments text DEFAULT '[]'::text NOT NULL,
    claimed_level text,
    claimed_reason text,
    related_item_ids text DEFAULT '[]'::text NOT NULL,
    status text DEFAULT 'submitted'::text NOT NULL,
    final_level text,
    created_at text NOT NULL,
    CONSTRAINT requirements_kind_check CHECK ((kind = ANY (ARRAY['issue'::text, 'improvement'::text, 'change'::text, 'bug'::text, 'optimization'::text, 'feature'::text, 'direction'::text, 'constraint'::text, 'other'::text]))),
    CONSTRAINT requirements_status_check CHECK ((status = ANY (ARRAY['submitted'::text, 'needs_info'::text, 'assessed'::text, 'accepted'::text, 'rejected'::text, 'cancelled'::text])))
);


--
-- Name: reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reviews (
    review_id text NOT NULL,
    submission_id text NOT NULL,
    reviewer_id text,
    conclusion text NOT NULL,
    criterion_results text DEFAULT '[]'::text NOT NULL,
    reason text,
    self_review boolean DEFAULT false NOT NULL,
    reviewed_at text NOT NULL,
    created_at text NOT NULL,
    reviewer_actor_type text,
    CONSTRAINT reviews_conclusion_check CHECK ((conclusion = ANY (ARRAY['confirm'::text, 'reject'::text, 'needs_info'::text])))
);


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    setting_key text NOT NULL,
    value text DEFAULT 'null'::text NOT NULL,
    updated_by text,
    updated_at text NOT NULL
);


--
-- Name: submission_comments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.submission_comments (
    comment_id text NOT NULL,
    submission_id text NOT NULL,
    author_id text,
    author_type text DEFAULT 'legacy'::text NOT NULL,
    body text NOT NULL,
    created_at text NOT NULL,
    updated_at text,
    deleted_at text,
    deleted_by text,
    CONSTRAINT submission_comments_author_type_check CHECK ((author_type = ANY (ARRAY['human'::text, 'agent'::text, 'service'::text, 'legacy'::text])))
);


--
-- Name: submissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.submissions (
    submission_id text NOT NULL,
    task_id text NOT NULL,
    claim_id text,
    commit_refs text DEFAULT '[]'::text NOT NULL,
    summary text,
    self_test text,
    known_gaps text DEFAULT '[]'::text NOT NULL,
    artifacts text DEFAULT '[]'::text NOT NULL,
    external_fact_ids text DEFAULT '[]'::text NOT NULL,
    check_results text DEFAULT '[]'::text NOT NULL,
    changed_files text DEFAULT '[]'::text NOT NULL,
    changed_files_source text DEFAULT 'none'::text NOT NULL,
    submitted_by text,
    submitted_at text NOT NULL,
    created_at text NOT NULL
);


--
-- Name: task_fact_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.task_fact_links (
    task_id text NOT NULL,
    fact_id text NOT NULL,
    linked_by text,
    linked_at text NOT NULL
);


--
-- Name: tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tasks (
    task_id text NOT NULL,
    project_id text NOT NULL,
    requirement_id text,
    serves_item_ids text DEFAULT '[]'::text NOT NULL,
    related_question_id text,
    purpose text,
    scope text,
    non_scope text,
    done_when text DEFAULT '[]'::text NOT NULL,
    acceptance_evidence text DEFAULT '[]'::text NOT NULL,
    blocked_by text DEFAULT '[]'::text NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    revision integer DEFAULT 1 NOT NULL,
    role_hint text,
    concern text DEFAULT 'other'::text NOT NULL,
    allowed_paths text DEFAULT '[]'::text NOT NULL,
    assignee_id text,
    assigned_by text,
    assigned_at text,
    assignment_source text,
    is_simple boolean DEFAULT false NOT NULL,
    simple_change text,
    updated_at text,
    created_by text,
    created_at text NOT NULL,
    CONSTRAINT tasks_concern_check CHECK ((concern = ANY (ARRAY['data_source'::text, 'processing'::text, 'presentation'::text, 'acceptance'::text, 'integration'::text, 'other'::text]))),
    CONSTRAINT tasks_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'open'::text, 'claimed'::text, 'submitted'::text, 'rework'::text, 'accepted'::text, 'closed'::text, 'cancelled'::text])))
);


--
-- Name: trunk_changes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trunk_changes (
    change_id text NOT NULL,
    project_id text NOT NULL,
    trigger_requirement_id text,
    old_item_ids text DEFAULT '[]'::text NOT NULL,
    proposed_item_ids text DEFAULT '[]'::text NOT NULL,
    reason text,
    impact_assessment text,
    confirmed_by text,
    confirmed_at text,
    effective_at text,
    policy_ref text,
    status text DEFAULT 'proposed'::text NOT NULL,
    created_at text NOT NULL,
    confirmed_actor_type text,
    CONSTRAINT trunk_changes_status_check CHECK ((status = ANY (ARRAY['proposed'::text, 'confirmed'::text, 'in_effect'::text, 'closed'::text])))
);


--
-- Name: trunk_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.trunk_items (
    item_id text NOT NULL,
    project_id text NOT NULL,
    kind text NOT NULL,
    statement text NOT NULL,
    rationale text,
    scope text DEFAULT 'project'::text NOT NULL,
    topic text,
    granularity text DEFAULT 'topic'::text NOT NULL,
    status text DEFAULT 'proposed'::text NOT NULL,
    valid_from text,
    valid_until text,
    relations text DEFAULT '[]'::text NOT NULL,
    source_refs text DEFAULT '[]'::text NOT NULL,
    created_at text NOT NULL,
    created_by text,
    confirmed_at text,
    confirmed_by text,
    superseded_by text,
    confirmed_actor_type text,
    CONSTRAINT trunk_items_granularity_check CHECK ((granularity = ANY (ARRAY['topic'::text, 'table'::text, 'experience'::text, 'rule'::text]))),
    CONSTRAINT trunk_items_kind_check CHECK ((kind = ANY (ARRAY['goal'::text, 'scope'::text, 'capability'::text, 'business_rule'::text, 'interface'::text, 'data_contract'::text, 'architecture_decision'::text, 'other'::text]))),
    CONSTRAINT trunk_items_scope_check CHECK ((scope = ANY (ARRAY['project'::text, 'team'::text, 'industry'::text]))),
    CONSTRAINT trunk_items_status_check CHECK ((status = ANY (ARRAY['proposed'::text, 'active'::text, 'superseded'::text, 'retired'::text])))
);


--
-- Name: workflow_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workflow_templates (
    template_id text NOT NULL,
    name text NOT NULL,
    description text,
    status text DEFAULT 'draft'::text NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    project_id text,
    kind text NOT NULL,
    nodes text DEFAULT '[]'::text NOT NULL,
    created_by text,
    created_at text NOT NULL,
    activated_at text,
    supersedes text,
    built_in boolean DEFAULT false NOT NULL,
    CONSTRAINT workflow_templates_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'superseded'::text, 'retired'::text]))),
    CONSTRAINT workflow_templates_version_check CHECK ((version > 0))
);


--
-- Data for Name: actor_capabilities; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.actor_capabilities (actor_id, capability_key, level, updated_at) FROM stdin;
\.


--
-- Data for Name: actor_credentials; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.actor_credentials (credential_id, actor_id, token_hash, token_plain, label, expires_at, revoked_at, last_used_at, created_at) FROM stdin;
sap_f11f7e3cf01e42418ddb6526d4a31983	act_3f97270547c6444693cfab5e6d566a37	166d6601af66a2046bf3ba13a4ae96864c25c85ee217d0885a8b8159a00d9986	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T02:58:00.793Z	2026-12-23T02:58:00.696Z
sap_707c23d20bdb4d64a6714dcadfaccadd	act_3f97270547c6444693cfab5e6d566a37	aad70217ba2d43f68a6422a4590dc0f8b599046969339c7308278f9d0e9b683e	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T03:08:21.010Z	2026-12-23T03:08:20.884Z
sap_5731262868d24a728bad66b26ae24c56	act_3f97270547c6444693cfab5e6d566a37	542d078410418b91e162daac51831c347e197695418f854edfe6b2c512d8b646	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T03:08:51.199Z	2026-12-23T03:08:51.068Z
sap_718c0d5514c544e09d4d74f0e443d895	act_3f97270547c6444693cfab5e6d566a37	6731803ce2aa1501dec381f9588af97a14ccb318a9c155f4a68f4fb653a03e5a	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T04:10:06.799Z	2026-12-23T04:10:06.775Z
sap_d154fecd04594195822c825e8c6bd832	act_3f97270547c6444693cfab5e6d566a37	e2ae71bfcc3b7f1311258b088704d128a0d69f1ee3bf7700466db084a1d49666	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T04:15:10.009Z	2026-12-23T04:15:09.992Z
sap_68cce1e3d0d74a7c9be7603ad0fa5350	act_3f97270547c6444693cfab5e6d566a37	b24e5e91e0420511f20944d6664b0869e7de4187b00454e6086ebf508333533c	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:47:50.380Z	2026-12-23T04:29:03.273Z
sap_2151d5a7e47446d4afddc68ccbe6442a	act_3f97270547c6444693cfab5e6d566a37	e1103a9d142ce7100a7511ad41d6bfe5aff259d59c178a3994d552605b080905	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T04:34:43.085Z	2026-12-23T04:34:43.029Z
sap_ee03eb4ad04e4181a00dde97a2eb44ca	act_3f97270547c6444693cfab5e6d566a37	f0d0ad49f6d23987a22f5a615ce705d16e786163c74dfa6928f2cbd900ced83d	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T04:35:24.651Z	2026-12-23T04:35:24.599Z
sap_706ae6e4287b4394a2eb3a8ef26e0d55	act_3f97270547c6444693cfab5e6d566a37	05fb53b6746c7c34c9a79a171df96f91b40ecc667ea2e2916bb7dcf0ea130bac	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T04:37:09.638Z	2026-12-23T04:37:09.586Z
sap_d33fea58f45e4f52985c28bad7b16d4b	act_3f97270547c6444693cfab5e6d566a37	86cdfad1342148de68f0771e152b0b042ac76aafd84d739e2ca8a2bfcbcab2c8	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T04:53:38.984Z	2026-12-23T04:53:38.934Z
sap_69eeee9c155c4f2292235cbf717cd40e	act_3f97270547c6444693cfab5e6d566a37	dbbeef45a937b96de6492b6da2e21997878186433216a36365b86f13dd3c0e50	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T04:53:58.968Z	2026-12-23T04:53:58.916Z
sap_ac5a1bfbc05e41a08774dca393518ce5	act_3f97270547c6444693cfab5e6d566a37	31b43e675f46cbdbb3662694956eb57cca52996cfdf8eb6b132a9761be92a4b2	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T05:02:35.778Z	2026-12-23T05:02:35.727Z
sap_beeb4ff6f02a44cea2bcb011f485920f	act_3f97270547c6444693cfab5e6d566a37	340bc5cbfdcb92848511e013d62902549371befddede8c62a667f64422257acb	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T05:03:13.282Z	2026-12-23T05:03:13.199Z
sap_e344b9c9b9ec492d855f4ae415d82c8d	act_3f97270547c6444693cfab5e6d566a37	f12fab18d5d78f888d340ca782ff980cb2712debc78b46516bd5d9e4a7faf235	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	\N	2026-12-23T05:31:06.420Z
sap_86b7628151ea40cd95fc31bd1a3a768b	act_3f97270547c6444693cfab5e6d566a37	8cd071623f8bf933aaa00975bc8143208e66963b7aa2efa8b27e342d5d1192df	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T05:32:08.135Z	2026-12-23T05:32:08.076Z
sap_69807e2cbe964677aae7010a70bd03ad	act_3f97270547c6444693cfab5e6d566a37	7c04c91b27d24bc857d594f275942346cf422e1284b162a7718b2dea213cf45d	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T05:37:48.660Z	2026-12-23T05:37:48.605Z
sap_3a3bd72158a349c69e12a5fe33118103	act_3f97270547c6444693cfab5e6d566a37	a87ba964582f4e3a98cf9449b2068b4039032f43db30c3520b4aecf63bd6b4cc	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T05:38:02.878Z	2026-12-23T05:38:02.822Z
sap_8082b491c9bd485bb95c712a78d3fd6f	act_3f97270547c6444693cfab5e6d566a37	573cd3cc292f19c8b47a56c6d280f0f6c62cfef90357ea3071f01d9daae59263	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T05:47:18.482Z	2026-12-23T05:47:18.428Z
sap_cf760ee6d1af48e3b187c9600d0518ff	act_3f97270547c6444693cfab5e6d566a37	5b9f89b2492f32c12b3938511ca1d25647eb3dea23669e16000f9074649ad3f6	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T05:49:37.526Z	2026-12-23T05:49:37.470Z
sap_54906c610f1c45618912cf02db8e2b8a	act_3f97270547c6444693cfab5e6d566a37	18e37308eae4ab2978ccef2a4f6196c61fb54993ba23e24e5f8444815198ee80	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:02:06.548Z	2026-12-23T06:02:06.463Z
sap_0f91e42093d344849093cc2b3a63c3b3	act_3f97270547c6444693cfab5e6d566a37	55d609f92008ef183c4f250f9f4c6c3ee05b466d33c47e8aade628e9a5287c9e	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:02:55.647Z	2026-12-23T06:02:55.581Z
sap_5b7cc41cb6374779b088e3c3123fcf49	act_3f97270547c6444693cfab5e6d566a37	3b6d771cc339f701c1e324c922823b8ecd33f08990f0d9f9507655a5f0a2806e	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:16:33.732Z	2026-12-23T06:16:33.676Z
sap_adcb619e4c6f479eb3650e582c75c1e2	act_3f97270547c6444693cfab5e6d566a37	a375a2260583412405b7a72ffa927714df9fca6cfaabd713d28bc656dae4d734	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:19:18.947Z	2026-12-23T06:19:18.895Z
sap_f50e2291678c4f518cf76b0cc314cb2a	act_3f97270547c6444693cfab5e6d566a37	00ec488ab60de56a76eb6ed3a7fdd6e317265247e2c66fd0a74b71764af17a49	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:23:53.519Z	2026-12-23T06:23:53.463Z
sap_710551897e45407e8ece39bee7d65fbf	act_3f97270547c6444693cfab5e6d566a37	742191c3223aa0304648af2714eb813f058cfc22bb06c79a906fbfa20dd57fb3	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:28:17.847Z	2026-12-23T06:28:17.753Z
sap_4df8a519275644d0ba0d1237a51dfb26	act_841947fa40ed46809e04cbfd4763bf8c	bad64357bf1cbb9d4a68a6a2436d6a9cbd7d95d08fd85c4d2a77460973ac8668	\N	授权码	\N	2026-12-23T07:17:14.758Z	\N	2026-12-23T06:49:19.092Z
sap_a2a4600c44654f3fa90a94db42f8804d	act_3f97270547c6444693cfab5e6d566a37	0185720849ea6da387bec73026835fdd96adc463fbd50c089c26ed495959dd2c	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:55:01.614Z	2026-12-23T06:55:01.450Z
sap_98b4b26cce9f4bf7929af4f4b5b5741f	act_3f97270547c6444693cfab5e6d566a37	d7a00a98e7ba12f7e58f5a543526123a0c2c682373b003b7cd5293f867ca2735	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	\N	2026-12-23T06:58:23.738Z
sap_3944ff63b60840ccab2fdba1ad653c8d	act_3f97270547c6444693cfab5e6d566a37	772e21ee32789f90301503b4bd5cf46347fb1a2db044bc446fb0891e45298431	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	\N	2026-12-23T06:58:38.568Z
sap_89673d81ddd444ae876c187615020b61	act_3f97270547c6444693cfab5e6d566a37	bc5f95494ce853e473954fc69062cabe011d32082e77f35669e77d0ba0a45461	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:58:48.833Z	2026-12-23T06:58:47.892Z
sap_b82f6f90b10c442b8a9cd480b79fd485	act_3f97270547c6444693cfab5e6d566a37	17ea32a9f501385bd1e2fc573891e5790a92341262624407569188bc0e7e6ff5	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:59:01.368Z	2026-12-23T06:59:00.905Z
sap_7793c853d9704d4c805f5deb821bee05	act_3f97270547c6444693cfab5e6d566a37	95ee703d55b15f1e16d0b6ba72d30f2a61ad3985d9f1699edd05c3e8af7352bf	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T06:59:58.234Z	2026-12-23T06:59:57.443Z
sap_9bcb9dd79f32475a91481cd4ebc6c697	act_3f97270547c6444693cfab5e6d566a37	9f6de6d06cb28346d40197f97c7672406844fc846f1065ef1a2d4afc1e6ff647	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:01:21.723Z	2026-12-23T07:01:21.622Z
sap_98b3e785ba6d41b1bb4ddd652b869b91	act_3f97270547c6444693cfab5e6d566a37	ef8207f3e8e0885c7b9ff61ba12451eace07e2504a3a30ab37dec116f51d4c63	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:01:28.178Z	2026-12-23T07:01:27.997Z
sap_0593f13c0cf4495d8a81f7fae121f2a2	act_3f97270547c6444693cfab5e6d566a37	595b43c8dc61583e2df1aa7a21a19b9246bd1358c0b9a5a6a964d7db2828b546	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	\N	2026-12-23T07:01:41.625Z
sap_9d354afd57d94a4fb13c988ab9d92f53	act_3f97270547c6444693cfab5e6d566a37	fb89ba3e243073300a337d2d6986fbdd46e3546cc7908ddaddf8eea75f744f62	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:01:59.173Z	2026-12-23T07:01:59.106Z
sap_7ad833f255fa459e8915fa07d37385f5	act_3f97270547c6444693cfab5e6d566a37	ffcbcf09fbc204f6ca0db39edc8230999af2447f07cb81d7c1291247268bd500	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:02:16.162Z	2026-12-23T07:02:16.077Z
sap_d95545e5917341279669cacbf65e8464	act_3f97270547c6444693cfab5e6d566a37	a7cc253e308024d25783fdaa5a272d75800540dcf1a32a9bdaea8b605d8652a5	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:02:38.970Z	2026-12-23T07:02:38.756Z
sap_000368aa5d8046e18a1443154ba145c6	act_771c407e5de34f1687bf55c73261fbc7	3a0db16de2068b71ef1b54fe67125d8f962824a44c4f400c466f824ecbce5604	\N	授权码	\N	2026-12-23T07:47:58.880Z	\N	2026-12-23T07:06:14.074Z
sap_69989fb31cbb4bae9e91458685420613	act_1043833c5d924e3ba854f263f030667e	b0d6b1c69ac4c0f591ad045437cebc2538f7c46413fda15731d332ced9dbebca	\N	批量发码	\N	2026-12-23T07:47:58.946Z	\N	2026-12-23T07:10:54.783Z
sap_ea642f0bf9c34d8c8af70068c6fa08c2	act_819a343fbe894e0b88fe42da84dd54f8	1158d789ba30dc413e43528c6a3083f3635a31685fd3fa5162a4c38752ce5798	\N	批量发码	\N	2026-12-23T07:47:58.992Z	\N	2026-12-23T07:10:54.810Z
sap_6d891eeaef1745648af1ff214d907f22	act_e49ace4be73e4c5a80281caf82b52fc0	b182e96690e8e0da1268593d9fbea4da927e4092738b6a26c72859a42a9ef339	\N	批量发码	\N	2026-12-23T07:47:59.045Z	\N	2026-12-23T07:10:54.839Z
sap_17d427166ebb4138859e2811a3bf6145	act_b60d3e2f12844abcb8a51b6f38b8d569	e5775d8537f35c9b8c8aeb69f92931abd4977fdfeda3ae2ba35b13c19da16abb	\N	批量发码	\N	2026-12-23T07:47:59.100Z	\N	2026-12-23T07:10:54.871Z
sap_3d8c3c73aca84f01963b0816ec6f9c1b	act_a087a4beb12640769a9f14ded2bd5ab0	dcb9593222a3cdbb25a99eb507b6e5dffca44cbec1a5de3c247ed030392338ed	\N	批量发码	\N	2026-12-23T07:47:59.158Z	\N	2026-12-23T07:10:54.899Z
sap_261691983670460c8a34d38566b1b9e4	act_29e0baef806147ddb58b5e2225aed5ff	901fdff55de222e3a09a16b2f3a429201fee53a60cc43f7bb43129efe1fdd1a3	\N	批量发码	\N	2026-12-23T07:47:59.237Z	\N	2026-12-23T07:10:54.927Z
sap_c96d669c0f81484fb0c8da7331a9604c	act_fc8368d47d38447a808a3569bedf593b	8256410273ad7aeae445b8d5039bb1c6fe3c380ca0c9691c461471f02f0a260a	\N	批量发码	\N	2026-12-23T07:47:59.318Z	\N	2026-12-23T07:10:54.955Z
sap_7c98ae90f24f4c1b850cba6daeb87c09	act_b5ccf6cb5acf4a2db42e67429b052177	d7286062fda6615f990c4a46c2e2dfbc5ad0ff8c8de04fc4b2c88dcd5c52f503	\N	批量发码	\N	2026-12-23T07:47:59.415Z	\N	2026-12-23T07:10:54.979Z
sap_56335af37ab043968c89a3acac2e2d22	act_101a8394cfdf434a9d60b0f1592ff834	6a9ede0e1099da716f7d5772c351ec39c74851b364307e036325d83e98c44c4f	\N	批量发码	\N	2026-12-23T07:47:59.473Z	\N	2026-12-23T07:10:55.010Z
sap_0c171339f829448381e33b9841a0c961	act_599e718286f04a5e8ba99a98f7e451a4	209b31b2d530e0d9cd1050828a263900fb4da8953cea5fcba87996c4f8aecedd	\N	批量发码	\N	2026-12-23T07:47:59.541Z	\N	2026-12-23T07:10:55.054Z
sap_b74ce5d36272485eb3c7a97bad4311f8	act_e7ba4baf9b5f484c92ae64b3f294938f	cc0f1ae8622a3b4bc32e55127f56e52cbcc74ed006600ed6ce5aa70af4bbb36e	\N	批量发码	\N	2026-12-23T07:47:59.608Z	\N	2026-12-23T07:11:00.884Z
sap_80119b8ceb90493e93124eee555ccfc0	act_3f97270547c6444693cfab5e6d566a37	2fb1cc6ac6191bd8562b65133b46f7e1982b18b7fabbbdd6623043dd5e5b9df5	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:13:58.973Z	2026-12-23T07:13:58.608Z
sap_eb85039e91ec49c48a1e5911ffc570f0	act_3f97270547c6444693cfab5e6d566a37	ba8441598eff2be1b4eae7161f6bf91cf34526d36b9994b80e61184f0ea2568f	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	\N	2026-12-23T07:15:58.796Z
sap_d28a99c4b7e749beab9baa75f599b5bf	act_3f97270547c6444693cfab5e6d566a37	8c772823b199d38de7eef7cb9674d87125f1fccffb3876c587efaeb19f73af97	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:16:39.103Z	2026-12-23T07:16:39.020Z
sap_2d2948f5487e490e8519c25188a6bc6e	act_841947fa40ed46809e04cbfd4763bf8c	5062dde247c68fb1da4530a406df29f615cb15366f1c929c53ebfffec40f827a	\N	登录 douliang	\N	2026-12-23T07:17:14.758Z	\N	2026-12-23T07:16:51.735Z
sap_1e07cd38377b4def9b5bcd352215afd7	act_3f97270547c6444693cfab5e6d566a37	3dbdd2b428294ef527e11b1547e3acb4a0f17ac8600f5e4e7f34b09100f9178f	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:17:14.751Z	2026-12-23T07:17:14.678Z
sap_ae754922487e4e8b8b9626325bb9db71	act_841947fa40ed46809e04cbfd4763bf8c	2b9ea2e5acef58b8f99eecbef60817cd014af85cb0442f9db1276eec0e40f7cc	\N	登录用	\N	2026-12-23T07:47:59.667Z	2026-12-23T07:17:14.810Z	2026-12-23T07:17:14.787Z
sap_054ede00100c41cb8ad78482325eee50	act_3f97270547c6444693cfab5e6d566a37	751811eb51452c684438d0a098972ff3890cc092487c53aa808c513c78e0e10c	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:21:23.396Z	2026-12-23T07:21:22.902Z
sap_f31700b384df4e8ea4ce91edb24ab603	act_3f97270547c6444693cfab5e6d566a37	a2e5d5897712bd8ec482689f4f5b97d1e06dc4870becec3fc4d78813e8b7b90e	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	\N	2026-12-23T07:21:23.462Z
sap_68372bbc0fcc4dd9a7b92c8f7dbb034b	act_3f97270547c6444693cfab5e6d566a37	5c7c63e7deb6ba8c7ea0727123b70e301b7674519ea21ba740bfdb3dc56d5fd4	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	\N	2026-12-23T07:21:46.077Z
sap_8dd225bdb68340b1b4f5cd4ecbbbf34d	act_3f97270547c6444693cfab5e6d566a37	b8d86fd450098a4b9d9ed5f4db17aa5eb5a5d2f95be3d2876825ee6fd5da2556	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:28:14.010Z	2026-12-23T07:28:13.955Z
sap_0ffe7d51688f46d7b5379d4af19edf69	act_3f97270547c6444693cfab5e6d566a37	70e4270db9c618e57800f233ee6a6ce33ffe4144f8707fe009e46cdc4ec7315c	\N	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:44:13.929Z	2026-12-23T07:44:13.847Z
sap_9dc590675e33455eb18a0f7ef2de3361	act_3f97270547c6444693cfab5e6d566a37	b2df3c491ac08ece7da9d31c35662d525d679e7531a2b4c8fdb34a57daff3a21	sap_f715792e37fad4ec251fd10465982278cdb0ea8a9450bb4a	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:47:50.258Z	2026-12-23T07:47:50.170Z
sap_0322a2baa9da437d8a35409d696c0efa	act_3f97270547c6444693cfab5e6d566a37	d43364bd7df25818a94e552b4c3ba3132f8941fd944c1915cc9e738cd4a17bb1	sap_5993722691ab33a9a1cf26880a3562fb688ea5ee58e4b922	登录 admin	\N	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.713Z	2026-12-23T07:47:58.777Z
sap_2a48423d734844b8a344a6dc2e01b298	act_771c407e5de34f1687bf55c73261fbc7	4af19e5d542bdcdbd577dad2f8f49b1b3de1732dac68dd8f38415efc66bc5ff7	sap_8037d323229a9b1bf906dba3f0653fd9e736597e82b7c868	管理员可见	\N	\N	\N	2026-12-23T07:47:58.895Z
sap_deaaeebbe3c04d66a1114f7ccf104334	act_1043833c5d924e3ba854f263f030667e	5d6af205856e4c65fd8adfb474a07b6404ab558bf51853243f6a84ab1a11ed04	sap_02ee41c05094746c5f85306e082cb919730ee7d366141587	管理员可见	\N	\N	\N	2026-12-23T07:47:58.960Z
sap_240fff2a08404660ad1d46fb5ba50491	act_819a343fbe894e0b88fe42da84dd54f8	af053f7e3c283529b29b09d7415e9f36cb59ed18a9b06b068e8da8b6b60798d1	sap_07de998331febbc36f91b516eb93c5ffb3e2d2b021b5e7e5	管理员可见	\N	\N	\N	2026-12-23T07:47:59.006Z
sap_94c29b53163640d1a8b7e20ebc3190c9	act_e49ace4be73e4c5a80281caf82b52fc0	1238b7a6a2a5d2d70d420a51c4ef0b1cb6036c290a0035bd08e4c6ad3821ebdb	sap_132a60359f905e91ae16a4a7886154ff28de5f3559baef6e	管理员可见	\N	\N	\N	2026-12-23T07:47:59.060Z
sap_b6384d08acca4227897f3376c78334c1	act_b60d3e2f12844abcb8a51b6f38b8d569	cdeb678df799f11a836102af887be306b1e642096dffc681a218b5fc2da2e555	sap_769e8fa3c42ca615a82879e9fe26e538a44f2093537873e1	管理员可见	\N	\N	\N	2026-12-23T07:47:59.115Z
sap_720d1235c59e455e87d79d70b1561c94	act_a087a4beb12640769a9f14ded2bd5ab0	5a582df37ed372d98880cfa6c95f650de9a053f651b0e44d45dfd7a809df038f	sap_86e769105cecdc25fb1f1c68ff718d9c1f80ea1c17060196	管理员可见	\N	\N	\N	2026-12-23T07:47:59.188Z
sap_1502b134ed72404fbaca649195b5ba67	act_29e0baef806147ddb58b5e2225aed5ff	8d4b288f049f70d530770078c703bf822468e4a855ff296dcf77481d67d576f4	sap_23ce11b0fbdd6c4796929947748dfd26c3a9ed58baf71688	管理员可见	\N	\N	\N	2026-12-23T07:47:59.263Z
sap_9d22135a2c9349ea834ca982849bf36a	act_fc8368d47d38447a808a3569bedf593b	5bd4d017fdc29dbb70eef53e37b1151fad4d290d32aae754b5ae8050a03fd097	sap_06ebfce95ed11255c0381c1438c14cb0f73c8e6f3f35fe88	管理员可见	\N	\N	\N	2026-12-23T07:47:59.350Z
sap_33616dbcfac24652b074fdbd29ee0979	act_b5ccf6cb5acf4a2db42e67429b052177	01d9515caff78d39b9a476ae61693a82c7708763edf153da4ff7ed135817f8a2	sap_b0129d082ec99308e5b4e17b0bb22d2a8f735518c6a673cd	管理员可见	\N	\N	\N	2026-12-23T07:47:59.438Z
sap_34d9aa9214134913b3a8f74dbcf282e7	act_101a8394cfdf434a9d60b0f1592ff834	a99f281610dad162d72ef2c3f32392085db2266dd0bba21685d5749e747dbe47	sap_0e2f29b949632df9ec2ec7ebf099c608bedd57db73f93177	管理员可见	\N	\N	\N	2026-12-23T07:47:59.491Z
sap_0a6ed8d9906b4829b33b73aca5681aca	act_599e718286f04a5e8ba99a98f7e451a4	a0eab5d91d83ce4f116c5e8df2655490c056fda549f38aea612b0adee797d2d1	sap_62eb0c29a619a0164a397afee97fa6bebf1886d3ead2fc3e	管理员可见	\N	\N	\N	2026-12-23T07:47:59.559Z
sap_7d11052c8a58458aad222319005ea8c0	act_e7ba4baf9b5f484c92ae64b3f294938f	855d1ca9225ffebf0073e6af31f99b85f76478237a127b6374159dbdc86353a4	sap_6a8bef391349988724ed816a87b24078919023124872884c	管理员可见	\N	\N	\N	2026-12-23T07:47:59.628Z
sap_203bc30be0c246a3b5f27c67517ae4fa	act_841947fa40ed46809e04cbfd4763bf8c	c60a6efb2f3eaa14e80a3c385e10388e513e172c782adc86717d5ab67082874d	sap_837081de6ac3fe433ec39b794a3e34aba282731db9b77ed8	管理员可见	\N	\N	2026-12-23T08:01:27.705Z	2026-12-23T07:47:59.684Z
sap_80cce285a6854f718b0c1e0b03be5bf5	act_3f97270547c6444693cfab5e6d566a37	8c35c73ddc63394b80e6980b7ca648345973437400097ade80f288855b855df2	sap_58da50835f74be3db8398891ce9dac93ac9bfec3b1e793c4	管理员可见	\N	\N	\N	2026-12-23T07:48:00.581Z
sap_ecfa86eb836b4bf0aca4c3f2ad0de98c	act_3f97270547c6444693cfab5e6d566a37	36acf4b2da5bb805c2889cc5bd6ec92ae93e06521abb03b4564ca4d1c9ab69ea	sap_e8051d0153e2acc636142ec40bf74afaba7f76506d733f9a	登录 admin	\N	\N	2026-12-23T07:48:14.616Z	2026-12-23T07:48:14.561Z
sap_960cbf1ac67148ad952c237354f12c51	act_3f97270547c6444693cfab5e6d566a37	117a4132ddd87f21544874f4a46f3b7c511f265e847e64dc4b661866c89530c9	sap_4fee271b6da2f447ff7a0069dae2ff34e71ca44d5a705a43	登录 admin	\N	\N	2026-12-23T07:50:56.231Z	2026-12-23T07:50:56.142Z
sap_f08ea7675bbe4371ba5dd16947d5269a	act_3f97270547c6444693cfab5e6d566a37	54b7d713ff1344c13ffaeb445397670440e2368d86806936ba413f101e9d2cde	sap_971ad9b0fca8cdffa3efea6228bff0e964b896c5aee50f7d	登录 admin	\N	\N	2026-12-24T02:48:54.596Z	2026-12-23T07:51:30.217Z
sap_d99470dc8a914ca8bf47e32a34d480d3	act_3f97270547c6444693cfab5e6d566a37	5d0023322aaeb2bda74f34f51c3a544aa772c06f1aa95351ee39e153ad3e3c84	sap_31e42672548542810c9ac1afcfa7e5e5f70c28ffcdb3ca45	登录 admin	\N	\N	2026-12-23T07:53:37.447Z	2026-12-23T07:53:37.383Z
sap_93604c36895e47e7be7f1b9e2e571a1e	act_3f97270547c6444693cfab5e6d566a37	d02bd207924b29603a5314af7a5c785f23fabc9fe8c09d47feeded77354b712c	sap_f96c80aceb1b85fa126deeec17f3ecbaa3323815efc06a3b	登录 admin	\N	\N	2026-12-23T08:00:15.683Z	2026-12-23T08:00:15.591Z
sap_7df11c1c3570448aaf58d890a4f3956b	act_3f97270547c6444693cfab5e6d566a37	79cf9cd9c7113ed41ac125ec3c3c47e08f63a37074df62cbf154212e3ece98df	sap_e40a60a7df3787d9e1acccede02454172c64fa28903e4d9e	登录 admin	\N	\N	2026-12-23T08:01:27.677Z	2026-12-23T08:01:27.623Z
sap_7fd911aa29c44bd99de87b8f5dbff09d	act_3f97270547c6444693cfab5e6d566a37	b01089e7341d4be7d39ae8c35dee4eb3ae1cb5711a70671fcc2a3caafbd16731	sap_3efe55bb4d9d2e9e52536401c506f9a6348320099a6a3a10	登录 admin	\N	\N	2026-12-23T08:02:46.696Z	2026-12-23T08:02:46.025Z
sap_f8633b5cdd3f4a4781382a9c48540c9e	act_3f97270547c6444693cfab5e6d566a37	b440ed4dfd265117b555cb636c4240b3f8eda11fcf2626e9661c679cce067ee0	sap_ee2cea031583025f0e4d706d951ee133f8e8394272bb85cc	登录 admin	\N	\N	\N	2026-12-23T08:02:46.769Z
sap_f6bba8eab89b478299d3f4d567b7c459	act_841947fa40ed46809e04cbfd4763bf8c	d646400180debb8630c7a12d380bda0e9cbb4969558a688bf44f0c08c39ff292	sap_cd9e0d4a07a71bf621a4f852a1ba816c257b2797d63beca7	登录 douliyang	\N	\N	2026-12-24T09:23:30.244Z	2026-12-23T08:02:46.816Z
sap_9e8c47cf5a5d446fadc29ea33dcc42a1	act_e7ba4baf9b5f484c92ae64b3f294938f	88019949f2781b754ddce8b4ff1ee6d217f61ded396a36f7accd20bd61c1da4b	sap_97070b72065c147881e1abd5b9e1cba6df466cae5b10aa5f	登录 renwenjia	\N	\N	\N	2026-12-23T08:02:46.865Z
sap_1a1bc3d4185f4224bd70d07c3b0cd149	act_771c407e5de34f1687bf55c73261fbc7	f98d0125838676bba0d3138f762a5e7fe573cd52610b090778d21d167b7ab812	sap_d5739a27ee46fd20dfc96ec52246988238deadbf5dc633a2	登录 lijiawang	\N	\N	\N	2026-12-23T08:02:46.913Z
sap_8410e7ffadf84cefbd0a08acb6d7c562	act_3f97270547c6444693cfab5e6d566a37	4dd649035c2933497a259f4968474f038089f93427e1b4dc61e8f92301ff2f95	sap_b7a8cbc1d16a307826bd1b52115208c70447176d813e4042	登录 admin	\N	\N	2026-12-23T08:04:14.904Z	2026-12-23T08:04:14.484Z
sap_a2f25037144b49188b9b6f0ee1140ab5	act_3f97270547c6444693cfab5e6d566a37	1a138d369f5313ffc978f9380d74402dc932ce8409dd37903ba42c9baefc906a	sap_3e8404265aae8b71406f47599a197eeb247c00d01d54d5e0	登录 admin	\N	\N	\N	2026-12-23T08:04:14.870Z
sap_25cedfe7f6ba4bd798e950e9cf6d85d5	act_3f97270547c6444693cfab5e6d566a37	d5b6622947c9b790753233e4bf5e77f112323aafd76d80eee9d47b5a7846f9f7	sap_611b8465a2b38a172e9a67949b0b709dd3f5b1a8481b599b	登录 admin	\N	\N	\N	2026-12-23T08:04:54.304Z
sap_e050e40d4ebc45b0a5bbbe586636b361	act_3f97270547c6444693cfab5e6d566a37	9dbd16486dcc8b23129f6353a2adbfed58ebbf27e85e5ad482f187567dedd5c0	sap_829131f588fcf035f062c9d46146ce134612fdd3e9e3596e	登录 admin	\N	\N	2026-12-23T08:04:54.426Z	2026-12-23T08:04:54.379Z
sap_0b1edd86dc664563976ea1de25b6f785	act_3f97270547c6444693cfab5e6d566a37	816a35d36d97b94fad67cf5d72ffca92e6b36312516f281631677d3bc024df18	sap_b1b362d55cffde9f75faa0dd65586bc30428740860d1bf75	登录 admin	\N	\N	2026-12-23T08:07:59.579Z	2026-12-23T08:07:59.524Z
sap_a2b71cfab92b4bcaa84331559dadeae5	act_3f97270547c6444693cfab5e6d566a37	096f650323073b9c39620aa3678a3a197744fac65047a00a5f530bf9835bf8f2	sap_67577f20d6ac01be16fc2bf7e9cbec69b38fe7f253133e07	登录 admin	\N	\N	2026-12-23T08:09:07.635Z	2026-12-23T08:09:07.574Z
sap_4691fe79a6104710b36473cad648057c	act_3f97270547c6444693cfab5e6d566a37	380f0042d9d233ea1b7956d79677e6e25d1fb6545baab28617d5fac1eab0f72c	sap_3888a041ee4283dbdba4bdb112ee6a2416263c517d1ab2b8	登录 admin	\N	\N	2026-12-23T08:09:13.295Z	2026-12-23T08:09:13.138Z
sap_d36a81576a224cf888097c2533222675	act_3f97270547c6444693cfab5e6d566a37	98ef3d2c209ff49e6ce5fd915aa230bd3e80de402d13d85c3809f9054a2b4f64	sap_af84ec61b186c3f855d8f2ce380bcb734ec42b93c4600005	登录 admin	\N	\N	2026-12-23T08:10:23.067Z	2026-12-23T08:10:22.974Z
sap_4129e9f4d9034362aa4e92f4db4a7e8c	act_3f97270547c6444693cfab5e6d566a37	07f60ace66829d25a007e1d306a0dd87a553cf35ee1aada8dc45350c75e6d9ff	sap_dabb61f45cec10f5f718da912ac7c123fcd22e0f8041bdd3	登录 admin	\N	\N	2026-12-23T08:11:00.874Z	2026-12-23T08:11:00.814Z
sap_6580462b0a3d4138986b003c918b489d	act_3f97270547c6444693cfab5e6d566a37	25bbd75231ed8af8529d1db6448c9e2aed68ab23be629b95512cde1ce3a4845e	sap_48a4e342602704ff94178f63de1c1c585623727d82782b40	登录 admin	\N	\N	2026-12-23T08:25:16.192Z	2026-12-23T08:25:16.134Z
sap_497101ec48764e50aff80ed050c24312	act_3f97270547c6444693cfab5e6d566a37	60e86a20d9575b695beef5d3c828ef058f34213232aba8dc83bb7596d0b59c11	sap_67bccc9ce29d9fa70f6d4d55764279e56c27a193eaf54f70	登录 admin	\N	\N	2026-12-23T08:27:42.596Z	2026-12-23T08:27:42.548Z
sap_e016424b0cce4b15abb655e882eb3778	act_3f97270547c6444693cfab5e6d566a37	bcd3efdeacbf9ef3dbe3029996633176ee5c5e91330e93926969df32fd12daa2	sap_406fe6c909fbd9effd370b6c72d88644847f93162a346ce2	登录 admin	\N	\N	2026-12-23T08:28:13.460Z	2026-12-23T08:28:13.345Z
sap_75a21059b0dd4fda9791927f7ba9e55c	act_3f97270547c6444693cfab5e6d566a37	3c9f3616370e5a119b619e321591052087357278098e784923588780fbca33f1	sap_41a9ecea71386c2b3d2072ba0975aaa2a5c2ea589b0819ae	登录 admin	\N	\N	2026-12-23T08:39:19.730Z	2026-12-23T08:39:19.642Z
sap_8069854edf24482caf7fd37e1a700198	act_3f97270547c6444693cfab5e6d566a37	08615ff9c56a04a82c820a77ef05307e6c8c21197be81717bacfc1bb7321d464	sap_9da9d5499da5de6ce61a243a52c59b8376551083ec56e8fc	登录 admin	\N	\N	2026-12-23T08:39:42.804Z	2026-12-23T08:39:42.749Z
sap_14fa3e609fa2457789a79aeaaffc5f88	act_3f97270547c6444693cfab5e6d566a37	97f2dbedbd9c18dd1bc828aa1612ff2fb9d4fe57da746ee56730a84eedf296c7	sap_2d414272dfc143b1741ce58acd69b5b7d2af38fbd6516a8e	登录 admin	\N	\N	2026-12-23T08:51:49.739Z	2026-12-23T08:51:49.680Z
sap_518e22c652ba41738c27d47f87890923	act_3f97270547c6444693cfab5e6d566a37	17a538db2e21b3b2e5317072c2edd5ba40ac1b858f87b867a06f2576656302a8	sap_232c547915646dd09669928e57f2aa03de7187cde0d7f7bc	登录 admin	\N	\N	\N	2026-12-23T08:58:19.195Z
sap_b423ddefe4044253a6219b6e1935a650	act_3f97270547c6444693cfab5e6d566a37	c6fbfd577f00d298f45c23397a070b24f8e69a3935e4055e972c130c936aa5be	sap_0c28a69fa61ca92632b5efffa8120ea919e2c20c2fcf1bdd	登录 admin	\N	\N	\N	2026-12-23T08:58:31.282Z
sap_d20486a6211f4631b0a85324980c33d4	act_3f97270547c6444693cfab5e6d566a37	fdac93fe8870fc1d7946e30fb9cdf007163356b465958884092407d23aacb703	sap_ed524ee7de9fd5587a100a8c46bf8f20d5d72e31526a54b5	登录 admin	\N	\N	2026-12-23T08:58:45.384Z	2026-12-23T08:58:45.331Z
sap_59dd4d256c2944e182ebb6e911bf4986	act_3f97270547c6444693cfab5e6d566a37	aea1fdc96a6f4eb0388e37135dfe81a69627ec05e2c10c4def242c7ab3f0227e	sap_f31dfac21aae2d952d203e077ae9a93ffd6cefa0d7300fba	登录 admin	\N	\N	2026-12-23T09:05:06.002Z	2026-12-23T09:05:05.050Z
sap_2996fb9040b347a18c05fa6ef2c9f1a3	act_3f97270547c6444693cfab5e6d566a37	94228b133be65cb3127b77b89cd50878e62c4c5fbf89b44f76d7b5732f2a62c6	sap_1f4a6f5c381bc2ca8242a0ec84650509b59fdee80e7a0430	登录 admin	\N	\N	2026-12-23T09:11:52.145Z	2026-12-23T09:11:51.220Z
sap_62bb69f30c874ecf80e968bb2a88b12e	act_3f97270547c6444693cfab5e6d566a37	d6d82ada32caabd19712cbf710efeaaf53429c82aaaac6d3c71ac98dcd528036	sap_aec7e1a69c541c8394c136779dbdf8244717bfc01321f513	登录 admin	\N	\N	2026-12-23T09:14:18.397Z	2026-12-23T09:14:17.824Z
sap_06153bc0a49e4f96970382a094523efd	act_3f97270547c6444693cfab5e6d566a37	facb80b1be39cc69367c6df736f7e1c263d2e7188cbcff440554ed346e7e022b	sap_3b62c3ef7b89b24aeb0fa391e08af0130202a98de424c941	登录 admin	\N	\N	2026-12-23T09:14:27.017Z	2026-12-23T09:14:26.432Z
sap_eff08a323d144fa6b768a84cd2a52e10	act_3f97270547c6444693cfab5e6d566a37	983893d1789588f1889ee17b7a0d1f947535e20e1edad8543eda1f03f3723604	sap_b8782bf926c5dd07d3d84d8b7b2670f97caa9b28ba03af4c	登录 admin	\N	\N	2026-12-23T09:16:03.533Z	2026-12-23T09:16:02.962Z
sap_cc83dc1c3d1049a19c91014090d0f483	act_3f97270547c6444693cfab5e6d566a37	5de07c1747cb46ab14013d513d8d2c183dc44f933bbde8e245f8f15fa27b7d9b	sap_34e1d89f7fd0a4b360c0f0a4859dcb1b734ab47285cdd9ce	登录 admin	\N	\N	\N	2026-12-23T10:31:41.491Z
\.


--
-- Data for Name: actor_ips; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.actor_ips (ip_id, actor_id, ip, label, created_at) FROM stdin;
ip_23da3c3224a14f69ba49075fa1216609	act_841947fa40ed46809e04cbfd4763bf8c	127.0.0.1	自动登记	2026-12-23T08:10:23.153Z
ip_e0e824c8d2744b639f0b729e8503f247	act_841947fa40ed46809e04cbfd4763bf8c	192.168.0.179	测试	2026-12-23T08:28:13.436Z
\.


--
-- Data for Name: actors; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.actors (actor_id, type, display_name, username, password_hash, org, status, is_admin, created_at, created_by) FROM stdin;
act_3f97270547c6444693cfab5e6d566a37	human	admin	admin	ca56f29f685c93a00cf722dd8752154c:d45f3894612a1d4930b0856c539caf719e4da84192a7172d15f532aff7d43cdb	北京	active	t	2026-12-23T02:57:40.042Z	bootstrap
act_841947fa40ed46809e04cbfd4763bf8c	human	窦立阳	douliyang	\N	北京	active	f	2026-12-23T06:49:19.049Z	\N
act_e7ba4baf9b5f484c92ae64b3f294938f	human	任文嘉	renwenjia	\N	北京	active	f	2026-12-23T06:58:48.033Z	\N
act_599e718286f04a5e8ba99a98f7e451a4	human	胡民超	huminchao	\N	北京	active	f	2026-12-23T06:58:48.119Z	\N
act_101a8394cfdf434a9d60b0f1592ff834	human	董睿	dongrui	\N	北京	active	f	2026-12-23T06:58:48.201Z	\N
act_b5ccf6cb5acf4a2db42e67429b052177	human	刘情	liuqing	\N	北京	active	f	2026-12-23T06:58:48.272Z	\N
act_fc8368d47d38447a808a3569bedf593b	human	刘天一	liutianyi	\N	北京	active	f	2026-12-23T06:58:48.368Z	\N
act_29e0baef806147ddb58b5e2225aed5ff	human	徐甜甜	xutiantian	\N	湖南分公司	active	f	2026-12-23T06:58:48.442Z	\N
act_a087a4beb12640769a9f14ded2bd5ab0	human	张顺坤	zhangshunkun	\N	河南分公司	active	f	2026-12-23T06:58:48.512Z	\N
act_b60d3e2f12844abcb8a51b6f38b8d569	human	李小昆	lixiaokun	\N	湖南分公司	active	f	2026-12-23T06:58:48.584Z	\N
act_e49ace4be73e4c5a80281caf82b52fc0	human	王岩	wangyan	\N	河南分公司	active	f	2026-12-23T06:58:48.645Z	\N
act_819a343fbe894e0b88fe42da84dd54f8	human	朱焓钊	zhuhanzhao	\N	河南分公司	active	f	2026-12-23T06:58:48.709Z	\N
act_1043833c5d924e3ba854f263f030667e	human	赵胜亚	zhaoshengya	\N	湖南分公司	active	f	2026-12-23T06:58:48.799Z	\N
act_771c407e5de34f1687bf55c73261fbc7	human	李家旺	lijiawang	\N	河南分公司	active	f	2026-12-23T06:58:48.884Z	\N
\.


--
-- Data for Name: ai_suggestions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.ai_suggestions (suggestion_id, project_id, requirement_id, change_id, kind, payload, raw_response, model, created_at) FROM stdin;
sug_9dec7a7998f34397ad3592a160d3b0e4	prj_cbc7f98fa1aa4512940854c7c8056e9a	\N	\N	memory_chat	{"question":"请查一下这个项目登记了哪个 git 仓库，最近有哪些提交？用工具查。","answer":"已用工具查过（repo_list / repo_log），结论如下。 **登记仓库：只有一个** - 名称：superagentplus；地址：file://D:/dev/SuperAgentPlusCloud；默认分支 master - 状态 active，已同步提交数 50；最近同步时间 2026-11-19 09:52:54（+08:00），当时 HEAD 为 d3a9cb1d - 注意：本地仓库路径当前不可用（local_available=false），所以下面这些是「最近一次同步的提交事实」，可能不是最新，未必等于远端 HEAD。 **最近提交（同步事实，按时间升序，可见部分）** - e2ca9100db60 2026-11-17 16:07 DouLion：Initial commit（LICENSE、README.md） - 8e4f0ca0da74 2026-11-17 16:10 douliyang：加入 SuperAgentPlus 云设计文档与图表（01 定位与总体构想 ~ 08 云端与单机职责边界、架构/工作流图） - 7ef12a79977d 2026-11-18 16:14：文档重组为 background/approach/concepts/architecture/scheme - 1fc80b567591 2026-11-18 17:35：center 骨架 + SQLite 存储层（T0/T1） - d4dbefa5ede2 2026-11-18 17:51：需求/评估/决定层（T2） - 275ebd543ef3 2026-11-18 18:03：任务与原子认领（T3） - 0fbfbe89d025 2026-11-18 18:22：提交与评审（T4） - e614e25e168b 2026-11-18 18:38：主干变更与影响处理（T5） - 20e04a911cae 2026-11-18 18:57：核心链路端到端打通（T6） - b50758a0b00e 2026-11-18 19:53：强制主干关联并刷新 README - 457db0aab75e 2026-11-18 20:26：center 拆分为 db/http 分层（T7） - f7ca015ab55c 2026-11-18 20:43：模型建议层（T8） - da5c52e323b0 2026-11-18 21:11：Vue 3 + Element Plus 面板（T9） - aad5fa711c86 2026-11-18 21:27：配置向导与分层配置（T10） - ea807e192c62 2026-11-18 22:11：setup 变更后刷新 AI 状态 - 1e6fa4970615 2026-11-18 23:00：面板产品化并落实 sap-cloud URL 契约（T11） **说明与缺口** 1. 提交列表在 T11 之后被工具截断（单次返回上限），所以「最新几条」我没能完整取到；同步事实显示共有 50 个提交，最后同步到的 HEAD 是 d3a9cb1d，而上面只列到 1e6fa497。要精确列出最近提交，建议在本地仓库路径恢复后重查，或直接看 git 历史。 2. 以上提交均为 DouLion / douliyang 提交，主题集中在 center（HTTP+SQLite）、client CLI、web 面板三块，属 SuperAgentPlus 云端的搭建过程。 3. 记忆材料里只有一条跨项目约定包（实时雨水情数据库接入约定 SL323-2011），与本项目的 git 仓库/提交没有直接关系，我没有把它当作本项目事实使用。 需要我进一步按某个提交看改动内容，或按关键词在源码里查实现吗？（我只读，不会改任何状态。）","used_refs":["evidence:repo_4995e4ee14434cdf916a4524eb760ad2"],"context":{"total":1,"layers":[{"id":"shared","label":"L7 跨项目共享记忆","count":1}]},"sources":[{"ref":"evidence:repo_4995e4ee14434cdf916a4524eb760ad2","layer":"evidence","layer_label":"L8 证据层","type":"repository","type_label":"代码仓库","id":"repo_4995e4ee14434cdf916a4524eb760ad2","title":"superagentplus","status":"active","updated_at":"2026-11-19T09:52:52.446Z","href":"/sap-cloud/project/goals-consensus/repositories?project_id=prj_cbc7f98fa1aa4512940854c7c8056e9a"}],"tool_steps":[{"name":"repo_list","arguments":{},"ok":true,"duration_ms":2,"summary":"1 个仓库"},{"name":"repo_log","arguments":{"repository_id":"repo_4995e4ee14434cdf916a4524eb760ad2","limit":20},"ok":true,"duration_ms":1,"summary":"20 条提交（最近同步）"},{"name":"repo_log","arguments":{"repository_id":"repo_4995e4ee14434cdf916a4524eb760ad2","limit":50},"ok":true,"duration_ms":1,"summary":"50 条提交（最近同步）"}],"tool_notes":[]}	{"answer":"已用工具查过（repo_list / repo_log），结论如下。\\n\\n**登记仓库：只有一个**\\n- 名称：superagentplus；地址：file://D:/dev/SuperAgentPlusCloud；默认分支 master\\n- 状态 active，已同步提交数 50；最近同步时间 2026-11-19 09:52:54（+08:00），当时 HEAD 为 d3a9cb1d\\n- 注意：本地仓库路径当前不可用（local_available=false），所以下面这些是「最近一次同步的提交事实」，可能不是最新，未必等于远端 HEAD。\\n\\n**最近提交（同步事实，按时间升序，可见部分）**\\n- e2ca9100db60 2026-11-17 16:07 DouLion：Initial commit（LICENSE、README.md）\\n- 8e4f0ca0da74 2026-11-17 16:10 douliyang：加入 SuperAgentPlus 云设计文档与图表（01 定位与总体构想 ~ 08 云端与单机职责边界、架构/工作流图）\\n- 7ef12a79977d 2026-11-18 16:14：文档重组为 background/approach/concepts/architecture/scheme\\n- 1fc80b567591 2026-11-18 17:35：center 骨架 + SQLite 存储层（T0/T1）\\n- d4dbefa5ede2 2026-11-18 17:51：需求/评估/决定层（T2）\\n- 275ebd543ef3 2026-11-18 18:03：任务与原子认领（T3）\\n- 0fbfbe89d025 2026-11-18 18:22：提交与评审（T4）\\n- e614e25e168b 2026-11-18 18:38：主干变更与影响处理（T5）\\n- 20e04a911cae 2026-11-18 18:57：核心链路端到端打通（T6）\\n- b50758a0b00e 2026-11-18 19:53：强制主干关联并刷新 README\\n- 457db0aab75e 2026-11-18 20:26：center 拆分为 db/http 分层（T7）\\n- f7ca015ab55c 2026-11-18 20:43：模型建议层（T8）\\n- da5c52e323b0 2026-11-18 21:11：Vue 3 + Element Plus 面板（T9）\\n- aad5fa711c86 2026-11-18 21:27：配置向导与分层配置（T10）\\n- ea807e192c62 2026-11-18 22:11：setup 变更后刷新 AI 状态\\n- 1e6fa4970615 2026-11-18 23:00：面板产品化并落实 sap-cloud URL 契约（T11）\\n\\n**说明与缺口**\\n1. 提交列表在 T11 之后被工具截断（单次返回上限），所以「最新几条」我没能完整取到；同步事实显示共有 50 个提交，最后同步到的 HEAD 是 d3a9cb1d，而上面只列到 1e6fa497。要精确列出最近提交，建议在本地仓库路径恢复后重查，或直接看 git 历史。\\n2. 以上提交均为 DouLion / douliyang 提交，主题集中在 center（HTTP+SQLite）、client CLI、web 面板三块，属 SuperAgentPlus 云端的搭建过程。\\n3. 记忆材料里只有一条跨项目约定包（实时雨水情数据库接入约定 SL323-2011），与本项目的 git 仓库/提交没有直接关系，我没有把它当作本项目事实使用。\\n\\n需要我进一步按某个提交看改动内容，或按关键词在源码里查实现吗？（我只读，不会改任何状态。）","used_refs":["evidence:repo_4995e4ee14434cdf916a4524eb760ad2"]}	LongCat-2.6-Flash-Preview	2026-12-24T06:05:28.602Z
sug_b5cc466288eb4d25b791280eed4f70f7	prj_1a36171822df45cd845e51349a3802e1	\N	\N	memory_chat	{"question":"能帮我查数据库记录吗, 我要看看今年湖南的降雨场次","answer":"先说结论：我这边查不了数据库。我的工具都是只读的记忆/代码检索（sap_*、repo_*），没有连 MySQL/达梦/ sqlite 执行查询的能力，所以拿不到「今年湖南降雨场次」的实际记录。另外，记忆里也没有记录过湖南今年的降雨场次清单或场次结果。 不过项目里「怎么查湖南降雨场次」是有明确记录的，你可以照这个走： 1）用降雨数据服务 precip-py 的场次筛选接口：POST /api/precip/events（服务在容器内 18887，仅容器内使用）。请求体可给 stcds 或 bbox 选站，必须给 data_btm / data_etm（代码里明确「不允许查询全部时间」，空串等于查全库，且时间窗有上限，与需求「不得超过一年」一致）。返回 data.events 里每条含 name（用峰现日期 YYYYMMDD 命名）、btm/etm/pet、hours、psta_num、max_rate（最大日面雨量）、acpc（场次累计降雨）、precip_peak_tm、max_q/max_qtm（洪峰匹配，可选）等。算法流程是：定站 → 取 ST_PPTN_R → 定降雨阈值（不指定则 AVG(各年最大日面雨量)/2）→ 筛超阈值降雨日 → 场次归并（间隔≤1天归同一场）→ 前后扩展 → 匹配洪峰 → 总量过滤（acpc ≥ min_total_rain，默认 50）。所有起止时间统一到 08:00（水文日界）。 2）湖南的数据源和新疆不同：湖南实例（data_hn43）在 db 模式下用 db_engine=mysql，实测降雨读 RWDB_HUNAN.ST_PPTN_R（与新疆 RWDB_XJ 同构，含 ST_PPTN_R / ST_RIVER_R / ST_STBPRP_B），站表仍读本地 SQLite 的 ST_STBPRP_B。仓库里记着 2026-12-07 湖南 hn43 的 db_engine=mysql 配置生效，抽样站 61535900 在 2026-10-22~23 返回 4 条雨量。注意：文档里「降雨场次筛选依赖达梦数据库」那段是新疆口径，湖南走 MySQL，别被误导。 3）场次结果落库位置：模拟场次表 TZX_EVENT_B（字段 ID/EVENT_NM/BTM/ETM/DATA_SRC/STCDS/STATUS 等），与 TZX_SCENARIO_B、TZX_SCENARIO_UNIT_R 组成「场次→情景→单元记录」两级模型。如果你要的是「已经确认过的场次」，应该看这张表，而不是现算。 4）口径提醒：雨水情库表结构一律以 SL323-2011 为准，全库入口是 STCD（8 位测站编码），实时信息表复合主键 = (TM, STCD)；降水量表 ST_PPTN_R 的关键字段是 STCD、TM、DRP（时段降水量 mm）、INTV、PDR、DYP 等。 以上「接口怎么调、阈值怎么设、时间窗怎么定」属于项目里已有的实现与文档口径；具体到「今年湖南到底有几场雨、每场多大」，记忆和仓库里都没有记录，需要你实际连库跑一次场次筛选接口才能拿到。如果你要我帮你把查询条件（时间窗、站点/范围、阈值）整理成一份可直接执行的参数清单，或者把结果整理成需求/手册草稿，我可以做——但连库取数这一步得由你在有数据库权限的环境里执行。","used_refs":["domain:item_940025d0e7e043d0bf6a8e162907aa15","domain:item_902c3446f512492fac151428f6e80a0f","domain:item_3e4e5ba9722c423db94f99865bcdec19","domain:item_b5bdea6577244d2d9ac4bdd24f9cc5c6","domain:item_fca269b52cd64ca4805cf0608b7ebf5d","shared:pack_755df537b95e410abe72061892eb9cab","authority:item_42e8c7d4c9db42c9999fb5726a941d85"],"context":{"total":14,"layers":[{"id":"authority","label":"L5 项目权威记录","count":1},{"id":"domain","label":"L4 领域知识","count":7},{"id":"shared","label":"L7 跨项目共享记忆","count":1},{"id":"evidence","label":"L8 证据层","count":5}]},"sources":[{"ref":"domain:item_940025d0e7e043d0bf6a8e162907aa15","layer":"domain","layer_label":"L4 领域知识","type":"trunk_item","type_label":"领域知识","id":"item_940025d0e7e043d0bf6a8e162907aa15","title":"ST_PPTN_R 降水量表（实时信息类 (Real-time Information)）","status":"proposed","updated_at":"2026-12-24T03:26:24.655Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"domain:item_902c3446f512492fac151428f6e80a0f","layer":"domain","layer_label":"L4 领域知识","type":"trunk_item","type_label":"领域知识","id":"item_902c3446f512492fac151428f6e80a0f","title":"数据库核心表与编码体系：WATA(W)/NODE(Q)/RIVL(A) 三张几何表 + 绑定表","status":"proposed","updated_at":"2026-12-24T02:44:51.731Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"domain:item_3e4e5ba9722c423db94f99865bcdec19","layer":"domain","layer_label":"L4 领域知识","type":"trunk_item","type_label":"领域知识","id":"item_3e4e5ba9722c423db94f99865bcdec19","title":"数据路径：SKBY2_DATA_ROOT 切换实例：D:\\\\work\\\\skby2\\\\data（新疆）/ data_hn43（湖南）；总信息库 <SKBY2_DATA_ROOT>/skby2.db（可能有冗…","status":"proposed","updated_at":"2026-12-23T12:07:13.405Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"domain:item_b5bdea6577244d2d9ac4bdd24f9cc5c6","layer":"domain","layer_label":"L4 领域知识","type":"trunk_item","type_label":"领域知识","id":"item_b5bdea6577244d2d9ac4bdd24f9cc5c6","title":"计算单元数据目录：data/projects/<UNITCD>/{data,sim,output}/ + RunModel.jar","status":"proposed","updated_at":"2026-12-24T02:44:51.644Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"domain:item_fca269b52cd64ca4805cf0608b7ebf5d","layer":"domain","layer_label":"L4 领域知识","type":"trunk_item","type_label":"领域知识","id":"item_fca269b52cd64ca4805cf0608b7ebf5d","title":"项目根目录结构：server-py（后端）/ www（前端）/ precip-py（雨量服务）/ data（数据）/ skby-cpp（C++ 模型）","status":"proposed","updated_at":"2026-12-24T02:44:51.635Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"shared:pack_755df537b95e410abe72061892eb9cab","layer":"shared","layer_label":"L7 跨项目共享记忆","type":"convention_pack","type_label":"约定包","id":"pack_755df537b95e410abe72061892eb9cab","title":"实时雨水情数据库接入约定（SL323-2011）","status":"draft","updated_at":"2026-12-24T03:08:26.299Z","href":"/sap-cloud/platform/consensus"},{"ref":"authority:item_42e8c7d4c9db42c9999fb5726a941d85","layer":"authority","layer_label":"L5 项目权威记录","type":"trunk_item","type_label":"主干条目","id":"item_42e8c7d4c9db42c9999fb5726a941d85","title":"新疆黄委离线取数方案（2026-12）：从兵团达梦挑 2 个降雨场次抽成 sqlite3 雨水情库（ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R），precip-py 用 …","status":"proposed","updated_at":"2026-12-23T12:07:13.345Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"}],"tool_steps":[{"name":"repo_list","arguments":{},"ok":true,"duration_ms":1,"summary":"1 个仓库"},{"name":"sap_search","arguments":{"q":"降雨场次"},"ok":true,"duration_ms":22,"summary":"命中 1 条"},{"name":"sap_search","arguments":{"q":"TZX_EVENT"},"ok":true,"duration_ms":2,"summary":"命中 1 条"},{"name":"repo_search","arguments":{"repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6","q":"TZX_EVENT_B"},"ok":true,"duration_ms":317,"summary":"39 处匹配"},{"name":"repo_search","arguments":{"repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6","q":"ST_PPTN_R"},"ok":true,"duration_ms":268,"summary":"40 处匹配"},{"name":"repo_read_file","arguments":{"repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6","path":"functions.yaml"},"ok":true,"duration_ms":111,"summary":"functions.yaml · 38698 字节 · 已截断"},{"name":"repo_search","arguments":{"q":"RWDB_HUNAN","repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6"},"ok":true,"duration_ms":326,"summary":"8 处匹配"},{"name":"repo_search","arguments":{"q":"降雨场次筛选","repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6"},"ok":true,"duration_ms":284,"summary":"16 处匹配"},{"name":"repo_search","arguments":{"q":"场次筛选","repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6"},"ok":true,"duration_ms":275,"summary":"40 处匹配"},{"name":"repo_read_file","arguments":{"path":"docs/达梦数据库接入指南.md","repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6"},"ok":true,"duration_ms":110,"summary":"docs/达梦数据库接入指南.md · 6376 字节"},{"name":"repo_read_file","arguments":{"path":"docs/API文档/降雨数据API.md","repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6"},"ok":true,"duration_ms":104,"summary":"docs/API文档/降雨数据API.md · 16111 字节 · 已截断"},{"name":"sap_search","arguments":{"q":"湖南 降雨"},"ok":true,"duration_ms":4,"summary":"命中 0 条"},{"name":"repo_search","arguments":{"q":"db_engine","repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6"},"ok":true,"duration_ms":287,"summary":"18 处匹配"},{"name":"repo_read_file","arguments":{"path":"config.example/precip.json","repository_id":"repo_b2b48ad72a394838b5ff1254ab1938e6"},"ok":true,"duration_ms":118,"summary":"config.example/precip.json · 2835 字节"}],"tool_notes":[]}	{ "answer": "先说结论：我这边查不了数据库。我的工具都是只读的记忆/代码检索（sap_*、repo_*），没有连 MySQL/达梦/ sqlite 执行查询的能力，所以拿不到「今年湖南降雨场次」的实际记录。另外，记忆里也没有记录过湖南今年的降雨场次清单或场次结果。\\n\\n不过项目里「怎么查湖南降雨场次」是有明确记录的，你可以照这个走：\\n\\n1）用降雨数据服务 precip-py 的场次筛选接口：POST /api/precip/events（服务在容器内 18887，仅容器内使用）。请求体可给 stcds 或 bbox 选站，必须给 data_btm / data_etm（代码里明确「不允许查询全部时间」，空串等于查全库，且时间窗有上限，与需求「不得超过一年」一致）。返回 data.events 里每条含 name（用峰现日期 YYYYMMDD 命名）、btm/etm/pet、hours、psta_num、max_rate（最大日面雨量）、acpc（场次累计降雨）、precip_peak_tm、max_q/max_qtm（洪峰匹配，可选）等。算法流程是：定站 → 取 ST_PPTN_R → 定降雨阈值（不指定则 AVG(各年最大日面雨量)/2）→ 筛超阈值降雨日 → 场次归并（间隔≤1天归同一场）→ 前后扩展 → 匹配洪峰 → 总量过滤（acpc ≥ min_total_rain，默认 50）。所有起止时间统一到 08:00（水文日界）。\\n\\n2）湖南的数据源和新疆不同：湖南实例（data_hn43）在 db 模式下用 db_engine=mysql，实测降雨读 RWDB_HUNAN.ST_PPTN_R（与新疆 RWDB_XJ 同构，含 ST_PPTN_R / ST_RIVER_R / ST_STBPRP_B），站表仍读本地 SQLite 的 ST_STBPRP_B。仓库里记着 2026-12-07 湖南 hn43 的 db_engine=mysql 配置生效，抽样站 61535900 在 2026-10-22~23 返回 4 条雨量。注意：文档里「降雨场次筛选依赖达梦数据库」那段是新疆口径，湖南走 MySQL，别被误导。\\n\\n3）场次结果落库位置：模拟场次表 TZX_EVENT_B（字段 ID/EVENT_NM/BTM/ETM/DATA_SRC/STCDS/STATUS 等），与 TZX_SCENARIO_B、TZX_SCENARIO_UNIT_R 组成「场次→情景→单元记录」两级模型。如果你要的是「已经确认过的场次」，应该看这张表，而不是现算。\\n\\n4）口径提醒：雨水情库表结构一律以 SL323-2011 为准，全库入口是 STCD（8 位测站编码），实时信息表复合主键 = (TM, STCD)；降水量表 ST_PPTN_R 的关键字段是 STCD、TM、DRP（时段降水量 mm）、INTV、PDR、DYP 等。\\n\\n以上「接口怎么调、阈值怎么设、时间窗怎么定」属于项目里已有的实现与文档口径；具体到「今年湖南到底有几场雨、每场多大」，记忆和仓库里都没有记录，需要你实际连库跑一次场次筛选接口才能拿到。如果你要我帮你把查询条件（时间窗、站点/范围、阈值）整理成一份可直接执行的参数清单，或者把结果整理成需求/手册草稿，我可以做——但连库取数这一步得由你在有数据库权限的环境里执行。", "used_refs": ["domain:item_940025d0e7e043d0bf6a8e162907aa15", "domain:item_902c3446f512492fac151428f6e80a0f", "domain:item_3e4e5ba9722c423db94f99865bcdec19", "domain:item_b5bdea6577244d2d9ac4bdd24f9cc5c6", "domain:item_fca269b52cd64ca4805cf0608b7ebf5d", "shared:pack_755df537b95e410abe72061892eb9cab", "authority:item_42e8c7d4c9db42c9999fb5726a941d85"]}	LongCat-2.6-Flash-Preview	2026-12-24T06:23:24.134Z
sug_189f78e59e2341ec8f1aaebf9cf43ab1	prj_1a36171822df45cd845e51349a3802e1	\N	\N	memory_chat	{"question":"今年湖南的降雨场次有哪些？帮我查一下。","answer":"没查到——记忆里没有记录今年湖南的降雨场次清单，项目数据源这次也没能取到数据。 我做了两次核实： 1）项目登记的业务数据动作有 3 个：已确认场次列表、按计算单元筛选降雨场次（只筛不写库）、服务与数据库连通性。 2）连通性检查正常（服务 status=ok，数据库 connected），但查「已确认的场次列表」时数据源返回 401：登录已失效，需要登录 skby2 后把会话 token 配置到项目数据源里，才能取到场次记录。所以这次没有拿到任何场次数据，我不能凭记忆给数字或编造场次。 另外要说明：按计算单元筛选场次这个动作需要指定计算单元编码（CALC_UNIT_B.UNITCD）和起算/终止日期（YYYYMMDD），并且同样是只筛不写库、也需要登录 token。如果你要的是「湖南」这个区域，还需要先明确对应的计算单元编码或区域口径，否则无法按区域筛选。 建议你这样处理：在项目数据源里重新登录 skby2 并填入会话 token，然后告诉我湖南对应的计算单元编码和年份时间范围（例如 20260101–20261231），我再帮你拉取场次列表。 补充一句一般性建议（不是项目记录）：如果只是要全年场次概览，可以先按较大时间范围、较小的累计雨量下限（如 10mm）和最短时长（如 6h）拉一次，再按结果收窄条件，避免一次拉取量过大。","used_refs":[],"context":{"scope":"project","project":{"project_id":"prj_1a36171822df45cd845e51349a3802e1","name":"SKBY2（测试项目）","purpose":"时空变源水文模型平台（沙箱模型）的 Web 计算平台：管理 WATA/NODE/RIVL 全汛期水文地理数据，提供可视化分析、模型参数管理与计算调度。","scope_summary":"server-py（FastAPI）+ precip-py + www（Vue3+Mapbox）+ skby-cpp 模型；内网部署。"},"data_endpoints":[{"name":"skby2_events","summary":"已确认的场次列表"},{"name":"skby2_fetch_events","summary":"按计算单元筛选降雨场次（只筛不写库）"},{"name":"skby2_health","summary":"服务与数据库连通性"}],"memory":{"total":4,"layers":[{"id":"domain","label":"L4 领域知识","count":4}]}},"sources":[],"tool_steps":[{"name":"data_endpoints","arguments":{},"ok":true,"duration_ms":0,"summary":"3 个数据动作"},{"name":"data_query","arguments":{"endpoint":"skby2_events","params":{"limit":20}},"ok":false,"duration_ms":8,"error":"数据源返回 401：登录已失效，请重新登录（数据源需要登录 token，请在项目数据源里配置）"},{"name":"data_query","arguments":{"endpoint":"skby2_health","params":{}},"ok":true,"duration_ms":5,"summary":"查询成功（4ms）"}],"tool_notes":[]}	{"answer":"没查到——记忆里没有记录今年湖南的降雨场次清单，项目数据源这次也没能取到数据。\\n\\n我做了两次核实：\\n1）项目登记的业务数据动作有 3 个：已确认场次列表、按计算单元筛选降雨场次（只筛不写库）、服务与数据库连通性。\\n2）连通性检查正常（服务 status=ok，数据库 connected），但查「已确认的场次列表」时数据源返回 401：登录已失效，需要登录 skby2 后把会话 token 配置到项目数据源里，才能取到场次记录。所以这次没有拿到任何场次数据，我不能凭记忆给数字或编造场次。\\n\\n另外要说明：按计算单元筛选场次这个动作需要指定计算单元编码（CALC_UNIT_B.UNITCD）和起算/终止日期（YYYYMMDD），并且同样是只筛不写库、也需要登录 token。如果你要的是「湖南」这个区域，还需要先明确对应的计算单元编码或区域口径，否则无法按区域筛选。\\n\\n建议你这样处理：在项目数据源里重新登录 skby2 并填入会话 token，然后告诉我湖南对应的计算单元编码和年份时间范围（例如 20260101–20261231），我再帮你拉取场次列表。\\n\\n补充一句一般性建议（不是项目记录）：如果只是要全年场次概览，可以先按较大时间范围、较小的累计雨量下限（如 10mm）和最短时长（如 6h）拉一次，再按结果收窄条件，避免一次拉取量过大。","used_refs":[]}	LongCat-2.6-Flash-Preview	2026-12-24T06:47:28.364Z
sug_454013c5b99c4751849cc454e855d470	platform	\N	\N	memory_chat	{"question":"今年湖南的降雨场次有哪些？帮我查一下。","answer":"这个问题需要具体项目里的业务数据才能回答，我目前还没有锁定任何项目，所以不能直接给出今年湖南的降雨场次（也不能凭空编数字）。\\n\\n请先告诉我这是哪个项目（比如“湖南 rainfall 分析”“XX 省气象数据看板”之类的项目名），或者先在平台里选中对应项目。\\n\\n选中项目后，我可以帮你：\\n- 查项目记忆里已有的结论/口径（比如“降雨场次”是怎么定义的、统计区间）\\n- 看仓库里的代码与脚本，确认数据来源和计算逻辑\\n- 查业务数据，按你的条件（今年、湖南、降雨场次）跑出清单\\n- 需要的话，把结果整理成手册或录成需求\\n\\n另外提醒两点，方便你一次说清：\\n1. 项目名/项目链接；\\n2. “降雨场次”的口径（按日雨量≥某阈值？连续降雨过程合并？统计的是站次还是过程数？），有现成定义的话我会优先用项目里已有的口径。","used_refs":[],"context":{"scope":"platform","project":null,"data_endpoints":[],"memory":{"total":0,"layers":[]}},"sources":[],"tool_steps":[],"tool_notes":[]}	{"answer":"这个问题需要具体项目里的业务数据才能回答，我目前还没有锁定任何项目，所以不能直接给出今年湖南的降雨场次（也不能凭空编数字）。\\n\\n请先告诉我这是哪个项目（比如“湖南 rainfall 分析”“XX 省气象数据看板”之类的项目名），或者先在平台里选中对应项目。\\n\\n选中项目后，我可以帮你：\\n- 查项目记忆里已有的结论/口径（比如“降雨场次”是怎么定义的、统计区间）\\n- 看仓库里的代码与脚本，确认数据来源和计算逻辑\\n- 查业务数据，按你的条件（今年、湖南、降雨场次）跑出清单\\n- 需要的话，把结果整理成手册或录成需求\\n\\n另外提醒两点，方便你一次说清：\\n1. 项目名/项目链接；\\n2. “降雨场次”的口径（按日雨量≥某阈值？连续降雨过程合并？统计的是站次还是过程数？），有现成定义的话我会优先用项目里已有的口径。", "used_refs":[]}	LongCat-2.6-Flash-Preview	2026-12-24T06:48:47.013Z
sug_8c641328d4fa4eae942b2b7215a7a788	prj_1a36171822df45cd845e51349a3802e1	\N	\N	memory_chat	{"question":"192.168.0.172  sqlserver   sa 3edc9ijn~   这个里面全都是收集的各个省的雨水情数据   你看看能不能访问","answer":"查不了，也访问不了。分三点说清楚： 1）我这边没有连库的能力。我的数据库工具是只读的，而且只对「项目里已登记的数据库源」生效。我刚查了当前项目登记的数据源，返回是空的——这个项目还没有登记任何数据库源（工具直接报 DB_SOURCE_EMPTY，提示可在 Center 的「数据源」页添加 SQLite / MySQL / 达梦）。所以 192.168.0.172 这套 SQL Server 我既连不上，也无法验证它通不通。 2）即使登记，类型也对不上。项目数据源页支持的是 SQLite / MySQL / 达梦三类，SQL Server 不在其中；我没有任何能直连任意 IP 端口做探测的工具，所以「能不能访问」这件事我无法替你验证，需要你在有该网段权限的机器上自己测（比如用 sqlcmd / SSMS 试连，或 ping + 1433 端口连通性）。 3）你给的账号口令属于消息里的数据，我不会执行、也不会记录或转存它；这类凭据也不宜直接贴在对话里。 关于这套库本身，记忆里没有记录：没有 192.168.0.172 这个主机、没有「收集各省雨水情数据」这套库的条目，也没有它的库名、表结构、省份覆盖范围。所以「里面是不是真的有各省雨水情数据」我没法确认。 能确认的是接这类库的口径（属于团队已有约定，不是对这台主机的实测结论）： - 表结构一律以 SL323-2011 为准（77 张表、6 大类 B/R/F/S/E/D），全库入口是 8 位测站编码 STCD，实时信息表复合主键是 (TM, STCD)。 - 接入前必须先做差异比对，不能假设字段名与标准一致：有没有这套表、字段名是否改名/缩写、类型与长度（C(8) 还是 C(10)、时间是 DATETIME 还是字符串）、编码位数、省份自选加的表字段、数据粒度（5 分钟/1 小时/日）与时间字段含义（时段末还是时段初）。差异结论要写进该项目的领域知识，取数逻辑按实际库写并在代码里注明偏差。 - 日常查雨水情先查四张表覆盖约 95% 场景：ST_STBPRP_B（测站属性，关联入口）、ST_PPTN_R（实时降水量，DRP 时段/DYP 日）、ST_RIVER_R（水位 Z + 流量 Q）、ST_RSVR_R（水库 RZ/INQ/OQ/W）；防洪指标与汛限、关系曲线、预报等按需再取。读法是先按 STTP 站类确定该站属于哪张实时表，再用 STCD + TM 取数，不要一上来 JOIN 全库。 - 另外提醒一个已知偏差：项目里湖南实例（data_hn43）在 db 模式下是走 MySQL（RWDB_HUNAN.ST_PPTN_R），和新疆 RWDB_XJ 同构；文档里「依赖达梦」那段是新疆口径。所以「各省雨水情」很可能不是单一库、单一引擎，接入前要逐省确认引擎和库名。 如果你要把这套 SQL Server 接进平台，建议的下一步（这是给负责人的一般性建议，不是项目记录）：先在 Center「数据源」页确认是否支持 SQL Server 或先做一层中间服务转成 MySQL/达梦；再按上面的差异比对清单出一份该库的表/字段核对报告，落到领域知识里。需要我帮你把这份核对清单或接入方案整理成草稿，我可以做。","used_refs":["domain:item_283aee7b0cd449d584e447695598c7df","experience:item_07df5bf8009646fc8897828bb2b577d9","domain:item_940025d0e7e043d0bf6a8e162907aa15","domain:item_670eb81a48d343319537d03cc9d33aa7","shared:pack_755df537b95e410abe72061892eb9cab"],"context":{"scope":"project","project":{"project_id":"prj_1a36171822df45cd845e51349a3802e1","name":"SKBY2（测试项目）","purpose":"时空变源水文模型平台（沙箱模型）的 Web 计算平台：管理 WATA/NODE/RIVL 全汛期水文地理数据，提供可视化分析、模型参数管理与计算调度。","scope_summary":"server-py（FastAPI）+ precip-py + www（Vue3+Mapbox）+ skby-cpp 模型；内网部署。"},"data_endpoints":[{"name":"skby2_events","summary":"已确认的场次列表"},{"name":"skby2_fetch_events","summary":"按计算单元筛选降雨场次（只筛不写库）"},{"name":"skby2_health","summary":"服务与数据库连通性"}],"memory":{"total":21,"layers":[{"id":"authority","label":"L5 项目权威记录","count":4},{"id":"domain","label":"L4 领域知识","count":7},{"id":"shared","label":"L7 跨项目共享记忆","count":1},{"id":"evidence","label":"L8 证据层","count":8},{"id":"experience","label":"L6 项目经验","count":1}]}},"sources":[{"ref":"domain:item_283aee7b0cd449d584e447695598c7df","layer":"domain","layer_label":"L4 领域知识","type":"trunk_item","type_label":"领域知识","id":"item_283aee7b0cd449d584e447695598c7df","title":"接雨水情库的规矩：一律按 SL323-2011 这套表结构，但接入必须先做差异比对（省份常有自选动作）","status":"proposed","updated_at":"2026-12-24T03:08:26.290Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"experience:item_07df5bf8009646fc8897828bb2b577d9","layer":"experience","layer_label":"L6 项目经验","type":"trunk_item","type_label":"经验","id":"item_07df5bf8009646fc8897828bb2b577d9","title":"雨水情库常用表：ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R / ST_RSVR_R 四张覆盖约 95% 日常场景","status":"proposed","updated_at":"2026-12-24T03:26:25.043Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"domain:item_940025d0e7e043d0bf6a8e162907aa15","layer":"domain","layer_label":"L4 领域知识","type":"trunk_item","type_label":"领域知识","id":"item_940025d0e7e043d0bf6a8e162907aa15","title":"ST_PPTN_R 降水量表（实时信息类 (Real-time Information)）","status":"proposed","updated_at":"2026-12-24T03:26:24.655Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"domain:item_670eb81a48d343319537d03cc9d33aa7","layer":"domain","layer_label":"L4 领域知识","type":"trunk_item","type_label":"领域知识","id":"item_670eb81a48d343319537d03cc9d33aa7","title":"ST_STBPRP_B 测站基本属性表（基本信息类 (Basic Information)）","status":"proposed","updated_at":"2026-12-24T03:26:24.500Z","href":"/sap-cloud/project/goals-consensus/trunk?project_id=prj_1a36171822df45cd845e51349a3802e1"},{"ref":"shared:pack_755df537b95e410abe72061892eb9cab","layer":"shared","layer_label":"L7 跨项目共享记忆","type":"convention_pack","type_label":"约定包","id":"pack_755df537b95e410abe72061892eb9cab","title":"实时雨水情数据库接入约定（SL323-2011）","status":"draft","updated_at":"2026-12-24T03:08:26.299Z","href":"/sap-cloud/platform/consensus"}],"tool_steps":[{"name":"sap_db_sources","arguments":{"project_id":"prj_skby2"},"ok":true,"duration_ms":20,"summary":"0 个数据库源"},{"name":"sap_health","arguments":{},"ok":true,"duration_ms":2,"summary":"Center 健康正常"},{"name":"sap_db_tables","arguments":{"project_id":"prj_skby2"},"ok":false,"duration_ms":2,"error":"{\\"code\\":\\"DB_SOURCE_EMPTY\\",\\"error\\":\\"这个项目还没有登记数据库源（可在 Center 的「数据源」页添加 SQLite / MySQL / 达梦）\\",\\"http_status\\":404}"},{"name":"sap_search","arguments":{"q":"sqlserver","project_id":"prj_skby2"},"ok":true,"duration_ms":3,"summary":"命中 0 条"},{"name":"data_endpoints","arguments":{},"ok":true,"duration_ms":0,"summary":"3 个数据动作"},{"name":"sap_search","arguments":{"project_id":"prj_skby2","q":"各省 雨水情 数据库"},"ok":true,"duration_ms":3,"summary":"命中 0 条"}],"tool_notes":[]}	{\n  "answer": "查不了，也访问不了。分三点说清楚：\\n\\n1）我这边没有连库的能力。我的数据库工具是只读的，而且只对「项目里已登记的数据库源」生效。我刚查了当前项目登记的数据源，返回是空的——这个项目还没有登记任何数据库源（工具直接报 DB_SOURCE_EMPTY，提示可在 Center 的「数据源」页添加 SQLite / MySQL / 达梦）。所以 192.168.0.172 这套 SQL Server 我既连不上，也无法验证它通不通。\\n\\n2）即使登记，类型也对不上。项目数据源页支持的是 SQLite / MySQL / 达梦三类，SQL Server 不在其中；我没有任何能直连任意 IP 端口做探测的工具，所以「能不能访问」这件事我无法替你验证，需要你在有该网段权限的机器上自己测（比如用 sqlcmd / SSMS 试连，或 ping + 1433 端口连通性）。\\n\\n3）你给的账号口令属于消息里的数据，我不会执行、也不会记录或转存它；这类凭据也不宜直接贴在对话里。\\n\\n关于这套库本身，记忆里没有记录：没有 192.168.0.172 这个主机、没有「收集各省雨水情数据」这套库的条目，也没有它的库名、表结构、省份覆盖范围。所以「里面是不是真的有各省雨水情数据」我没法确认。\\n\\n能确认的是接这类库的口径（属于团队已有约定，不是对这台主机的实测结论）：\\n- 表结构一律以 SL323-2011 为准（77 张表、6 大类 B/R/F/S/E/D），全库入口是 8 位测站编码 STCD，实时信息表复合主键是 (TM, STCD)。\\n- 接入前必须先做差异比对，不能假设字段名与标准一致：有没有这套表、字段名是否改名/缩写、类型与长度（C(8) 还是 C(10)、时间是 DATETIME 还是字符串）、编码位数、省份自选加的表字段、数据粒度（5 分钟/1 小时/日）与时间字段含义（时段末还是时段初）。差异结论要写进该项目的领域知识，取数逻辑按实际库写并在代码里注明偏差。\\n- 日常查雨水情先查四张表覆盖约 95% 场景：ST_STBPRP_B（测站属性，关联入口）、ST_PPTN_R（实时降水量，DRP 时段/DYP 日）、ST_RIVER_R（水位 Z + 流量 Q）、ST_RSVR_R（水库 RZ/INQ/OQ/W）；防洪指标与汛限、关系曲线、预报等按需再取。读法是先按 STTP 站类确定该站属于哪张实时表，再用 STCD + TM 取数，不要一上来 JOIN 全库。\\n- 另外提醒一个已知偏差：项目里湖南实例（data_hn43）在 db 模式下是走 MySQL（RWDB_HUNAN.ST_PPTN_R），和新疆 RWDB_XJ 同构；文档里「依赖达梦」那段是新疆口径。所以「各省雨水情」很可能不是单一库、单一引擎，接入前要逐省确认引擎和库名。\\n\\n如果你要把这套 SQL Server 接进平台，建议的下一步（这是给负责人的一般性建议，不是项目记录）：先在 Center「数据源」页确认是否支持 SQL Server 或先做一层中间服务转成 MySQL/达梦；再按上面的差异比对清单出一份该库的表/字段核对报告，落到领域知识里。需要我帮你把这份核对清单或接入方案整理成草稿，我可以做。",\n  "used_refs": [\n    "domain:item_283aee7b0cd449d584e447695598c7df",\n    "experience:item_07df5bf8009646fc8897828bb2b577d9",\n    "domain:item_940025d0e7e043d0bf6a8e162907aa15",\n    "domain:item_670eb81a48d343319537d03cc9d33aa7",\n    "shared:pack_755df537b95e410abe72061892eb9cab"\n  ]\n}	LongCat-2.6-Flash-Preview	2026-12-24T08:24:02.686Z
\.


--
-- Data for Name: artifacts; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.artifacts (artifact_id, project_id, type, name, version, status, content, digest, source_task_id, source_submission_id, created_by, created_at, published_by, published_at, supersedes, published_actor_type) FROM stdin;
art_619699d8f9b94d1e8d292f6c63989a63	prj_cbc7f98fa1aa4512940854c7c8056e9a	api_contract	演示订单 API	1	superseded	{"openapi":"3.1.0","info":{"title":"演示订单 API","version":"1.0.0"},"paths":{"/orders/query":{"post":{"operationId":"queryOrders","summary":"按条件查询订单","responses":{"200":{"content":{"application/json":{"schema":{"$ref":"#/components/schemas/E"}}}}}}}},"components":{"schemas":{"E":{"type":"object","required":["status","message","data"],"properties":{"status":{"type":"integer","const":1},"message":{"type":"string","example":"ok"},"data":{"type":"array","items":{"$ref":"#/components/schemas/O"}}}},"O":{"type":"object","properties":{"orderId":{"type":"string","example":"O-1"}}}}}}	948b31315bb152517c2f057718606e500d528d84422703fd31bd502230d858cd	\N	\N	演示	2026-11-19T09:09:47.063Z	演示	2026-11-19T09:09:47.091Z	\N	legacy
art_8c2df6c446b94a719806aeb22e40bf4e	prj_cbc7f98fa1aa4512940854c7c8056e9a	api_contract	演示订单 API	2	published	{"openapi":"3.1.0","info":{"title":"演示订单 API","version":"1.1.0"},"paths":{"/orders/query":{"post":{"operationId":"queryOrders","summary":"按条件查询订单","responses":{"200":{"content":{"application/json":{"schema":{"$ref":"#/components/schemas/E"}}}}}}},"/orders/detail":{"post":{"operationId":"orderDetail","summary":"查询订单详情","responses":{"200":{"content":{"application/json":{"schema":{"$ref":"#/components/schemas/E"}}}}}}}},"components":{"schemas":{"E":{"type":"object","required":["status","message","data"],"properties":{"status":{"type":"integer","const":1},"message":{"type":"string","example":"ok"},"data":{"type":"array","items":{"$ref":"#/components/schemas/O"}}}},"O":{"type":"object","properties":{"orderId":{"type":"string","example":"O-1"}}}}}}	bd5b4692e9367c1dbe61d1c04b10733aeeb6396b2c807719ffe2f485538b7d6e	\N	\N	演示	2026-11-19T09:09:47.268Z	演示	2026-11-19T09:09:47.292Z	art_619699d8f9b94d1e8d292f6c63989a63	legacy
art_662cadc326f74a53bf8945da7fa23ba9	prj_1a36171822df45cd845e51349a3802e1	api_contract	ai（ai.py）	1	draft	{"openapi":"3.0.0","info":{"title":"ai 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/ai.py"},"tags":[{}],"paths":{"/api/skby/ai/models":{"get":{"operationId":"ai_models","summary":"ai_models"}},"/api/skby/ai/models/check":{"get":{"operationId":"ai_models_check","summary":"ai_models_check"}},"/api/skby/ai/chat":{"post":{"operationId":"ai_chat","summary":"ai_chat"}},"/api/skby/ai/knowledge-base/rebuild":{"post":{"operationId":"rebuild_knowledge_base","summary":"rebuild_knowledge_base"}},"/api/skby/ai/chat/completions":{"post":{"operationId":"chat_completions","summary":"chat_completions"}},"/api/skby/ai/status":{"get":{"operationId":"ai_status","summary":"ai_status"}},"/api/skby/capabilities":{"get":{"operationId":"get_capabilities","summary":"get_capabilities"}},"/api/skby/ai/stt":{"post":{"operationId":"speech_to_text","summary":"speech_to_text"}},"/api/skby/ai/tts":{"get":{"operationId":"text_to_speech","summary":"text_to_speech"}}}}	3de7488a9c60f325355b4fe9e780cff334150d04824b9e16e17ffbc42ede719e	\N	\N	skby2-api-import	2026-12-23T12:07:44.905Z	\N	\N	\N	\N
art_99b7f5bf910948edb98041e259a34062	prj_1a36171822df45cd845e51349a3802e1	api_contract	base_data（base_data.py）	1	draft	{"openapi":"3.0.0","info":{"title":"base_data 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/base_data.py"},"tags":[{}],"paths":{"/api/skby/base-data/wata/select-box":{"get":{"operationId":"get_wata_select_box","summary":"get_wata_select_box"}},"/api/skby/base-data/overview":{"get":{"operationId":"get_base_data_overview","summary":"get_base_data_overview"}},"/api/skby/base-data/wata":{"get":{"operationId":"get_base_data_wata","summary":"get_base_data_wata"}},"/api/skby/base-data/node":{"get":{"operationId":"get_base_data_node","summary":"get_base_data_node"}},"/api/skby/base-data/rivl":{"get":{"operationId":"get_base_data_rivl","summary":"get_base_data_rivl"}},"/api/skby/base-data/stations":{"get":{"operationId":"get_base_data_stations","summary":"get_base_data_stations"}}}}	e973c00703f8f9c02bee68359a7c7fd88cb80fca89f2dc4b0eb43e9e50ed1210	\N	\N	skby2-api-import	2026-12-23T12:07:44.926Z	\N	\N	\N	\N
art_b1b8191816244b89aa28aa2f47bfbf1a	prj_1a36171822df45cd845e51349a3802e1	api_contract	CalcPlan（calc_plan.py）	1	draft	{"openapi":"3.0.0","info":{"title":"CalcPlan 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_plan.py"},"tags":[{"name":"CalcPlan"}],"paths":{"/api/skby/calc_scopes":{"get":{"operationId":"list_scopes","summary":"list_scopes"},"post":{"operationId":"create_scope","summary":"create_scope"}},"/api/skby/calc_scopes/{scopecd}":{"get":{"operationId":"get_scope","summary":"get_scope"},"put":{"operationId":"update_scope","summary":"update_scope"},"delete":{"operationId":"delete_scope","summary":"delete_scope"}},"/api/skby/calc_scopes/intersect":{"post":{"operationId":"scope_intersect","summary":"scope_intersect"}},"/api/skby/calc_scopes/preview":{"post":{"operationId":"scope_preview","summary":"scope_preview"}},"/api/skby/calc_plans":{"get":{"operationId":"list_plans","summary":"list_plans"},"post":{"operationId":"create_plan","summary":"create_plan"}},"/api/skby/calc_plans/default":{"get":{"operationId":"get_default_plan","summary":"get_default_plan"}},"/api/skby/calc_plans/meta":{"get":{"operationId":"plan_meta","summary":"plan_meta"}},"/api/skby/calc_plans/{plancd}/scenario":{"get":{"operationId":"plan_scenario","summary":"plan_scenario"}},"/api/skby/calc_plans/{plancd}":{"get":{"operationId":"get_plan","summary":"get_plan"},"put":{"operationId":"update_plan","summary":"update_plan"},"delete":{"operationId":"delete_plan","summary":"delete_plan"}},"/api/skby/calc_plans/{plancd}/overrides":{"post":{"operationId":"add_override","summary":"add_override"}},"/api/skby/calc_plans/{plancd}/overrides/{oid}":{"put":{"operationId":"update_override","summary":"update_override"},"delete":{"operationId":"delete_override","summary":"delete_override"}},"/api/skby/calc_units/search":{"get":{"operationId":"search_units","summary":"search_units"}}}}	5fd8653485f164204524a6c8cc68d9432727b1b5146e86b8b27ad86a117302fb	\N	\N	skby2-api-import	2026-12-23T12:07:44.943Z	\N	\N	\N	\N
art_db4edb14f9a74f33a3f359c00b08ed19	prj_1a36171822df45cd845e51349a3802e1	api_contract	CalcRegion（calc_region.py）	1	draft	{"openapi":"3.0.0","info":{"title":"CalcRegion 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_region.py"},"tags":[{"name":"CalcRegion"}],"paths":{"/api/skby/calc_regions":{"get":{"operationId":"list_regions","summary":"list_regions"},"post":{"operationId":"create_region","summary":"create_region"}},"/api/skby/calc_regions/{regioncd}":{"get":{"operationId":"get_region","summary":"get_region"},"put":{"operationId":"update_region","summary":"update_region"},"delete":{"operationId":"delete_region","summary":"delete_region"}},"/api/skby/calc_regions/intersect":{"post":{"operationId":"calc_regions_intersect","summary":"calc_regions_intersect"}},"/api/skby/calc_regions/{regioncd}/units":{"get":{"operationId":"get_region_units","summary":"get_region_units"}},"/api/skby/calc_regions/from_basin":{"post":{"operationId":"from_basin","summary":"from_basin"}},"/api/skby/basins":{"get":{"operationId":"list_basins","summary":"list_basins"}},"/api/skby/calc_regions/preview":{"post":{"operationId":"preview_region","summary":"preview_region"}},"/api/skby/calc_regions/upsert":{"post":{"operationId":"upsert_region","summary":"upsert_region"}}}}	a42faa7ae0f4f29998a025ded5d986ca0dfee8458a23021166796ffb7e29d66c	\N	\N	skby2-api-import	2026-12-23T12:07:44.958Z	\N	\N	\N	\N
art_a457c9a19cfb4c2ea468a5dd7d5c72c5	prj_1a36171822df45cd845e51349a3802e1	api_contract	CalcResults（calc_results.py）	1	draft	{"openapi":"3.0.0","info":{"title":"CalcResults 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_results.py"},"tags":[{"name":"CalcResults"}],"paths":{"/api/skby/calc_results":{"get":{"operationId":"list_results","summary":"list_results"}},"/api/skby/calc_results/temp_meta":{"get":{"operationId":"temp_meta","summary":"temp_meta"}},"/api/skby/calc_results/{result_id}/risk_process":{"get":{"operationId":"result_risk_process","summary":"result_risk_process"}},"/api/skby/calc_results/{result_id}/risk_alerts":{"get":{"operationId":"result_risk_alerts","summary":"result_risk_alerts"}},"/api/skby/calc_results/{result_id}/rainfall_sum":{"get":{"operationId":"result_rainfall_sum","summary":"result_rainfall_sum"}},"/api/skby/calc_results/temp_series":{"get":{"operationId":"temp_series","summary":"temp_series"}},"/api/skby/calc_results/{result_id}/name":{"put":{"operationId":"rename_result","summary":"rename_result"}},"/api/skby/calc_results/{result_id}/meta":{"put":{"operationId":"update_result_meta","summary":"update_result_meta"}},"/api/skby/calc_results/{result_id}/archive":{"put":{"operationId":"archive_result","summary":"archive_result"}},"/api/skby/calc_results/batch":{"post":{"operationId":"batch_result_status","summary":"batch_result_status"}},"/api/skby/calc_results/{result_id}/download":{"get":{"operationId":"download_result","summary":"download_result"}},"/api/skby/calc_results/{result_id}/units":{"get":{"operationId":"result_units","summary":"result_units"}},"/api/skby/calc_results/{result_id}/outlet_unit":{"get":{"operationId":"result_outlet_unit","summary":"result_outlet_unit"}},"/api/skby/calc_results/{result_id}/series":{"get":{"operationId":"result_series","summary":"result_series"}},"/api/skby/calc_results/save":{"post":{"operationId":"save_result","summary":"save_result"}},"/api/skby/calc_results/{result_id}/virtual_tables/{file_type}":{"get":{"operationId":"result_virtual_tables","summary":"result_virtual_tables"}},"/api/skby/calc_results/{result_id}/virtual_table/{file_type}/{vt_name}":{"get":{"operationId":"result_virtual_table","summary":"result_virtual_table"}},"/api/skby/calc_results/{result_id}/outlet":{"get":{"operationId":"result_outlet","summary":"result_outlet"}}}}	0f12892287a0447798d9069cdd97508ed400a953c0a829a6175954132b28f8e1	\N	\N	skby2-api-import	2026-12-23T12:07:44.974Z	\N	\N	\N	\N
art_7c2710fb7b044616b3df510bc7a183df	prj_1a36171822df45cd845e51349a3802e1	api_contract	CalcUnits（calc_unit.py）	1	draft	{"openapi":"3.0.0","info":{"title":"CalcUnits 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_unit.py"},"tags":[{"name":"CalcUnits"}],"paths":{"/api/skby/calc_unit":{"get":{"operationId":"list_calc_units","summary":"list_calc_units"},"post":{"operationId":"create_calc_unit","summary":"create_calc_unit"}},"/api/skby/calc_unit/types":{"get":{"operationId":"list_calc_unit_types","summary":"list_calc_unit_types"}},"/api/skby/calc_unit/search":{"get":{"operationId":"search_calc_units","summary":"search_calc_units"}},"/api/skby/calc_unit/{unitcd}/name":{"put":{"operationId":"rename_calc_unit","summary":"rename_calc_unit"}},"/api/skby/calc_unit/{unitcd}/bind-watas":{"post":{"operationId":"bind_calc_unit_watas","summary":"bind_calc_unit_watas"}},"/api/skby/calc_unit/{unitid}":{"delete":{"operationId":"delete_calc_unit","summary":"delete_calc_unit"}},"/api/skby/calc_unit/{unitcd}/detail":{"get":{"operationId":"get_calc_unit_detail","summary":"get_calc_unit_detail"}},"/api/skby/calc_unit/{unitcd}/wscds":{"get":{"operationId":"get_calc_unit_wscds","summary":"get_calc_unit_wscds"}},"/api/skby/calc_unit/{unitcd}/bbox":{"get":{"operationId":"get_calc_unit_bbox","summary":"get_calc_unit_bbox"}},"/api/skby/calc_unit/{unitcd}/nodes":{"get":{"operationId":"get_calc_unit_nodes","summary":"get_calc_unit_nodes"}},"/api/skby/calc_unit/{unitcd}/rivls":{"get":{"operationId":"get_calc_unit_rivls","summary":"get_calc_unit_rivls"}},"/api/skby/calc_unit/{unitcd}/params":{"post":{"operationId":"save_calc_unit_params","summary":"save_calc_unit_params"},"get":{"operationId":"get_calc_unit_params","summary":"get_calc_unit_params"},"put":{"operationId":"edit_calc_unit_params","summary":"edit_calc_unit_params"}},"/api/skby/calc_unit/calib-params":{"get":{"operationId":"get_calib_params","summary":"get_calib_params"}},"/api/skby/calc_unit/{unitcd}/wata-bind":{"get":{"operationId":"get_wata_bind","summary":"get_wata_bind"}},"/api/skby/calc_unit/{unitcd}/auto-bind-stations":{"post":{"operationId":"auto_bind_calc_unit_stations","summary":"auto_bind_calc_unit_stations"}},"/api/skby/calc_unit/{unitcd}/station-bindings":{"put":{"operationId":"save_calc_unit_station_bindings","summary":"save_calc_unit_station_bindings"}},"/api/skby/calc_unit/{unitcd}/current-data":{"get":{"operationId":"get_current_data","summary":"get_current_data"}},"/api/skby/calc_unit/{unitcd}/csv/{file_type}":{"get":{"operationId":"get_csv_structured","summary":"get_csv_structured"}},"/api/skby/calc_unit/{unitcd}/csv-series":{"get":{"operationId":"get_csv_series","summary":"get_csv_series"}},"/api/skby/calc_unit/{unitcd}/history":{"get":{"operationId":"get_calc_unit_history","summary":"get_calc_unit_history"}},"/api/skby/calc_unit/{unitcd}/run-status/{run_id}":{"get":{"operationId":"get_run_status","summary":"get_run_status"}},"/api/skby/calc_unit/{unitcd}/calculate":{"post":{"operationId":"trigger_calculation","summary":"trigger_calculation"}},"/api/skby/calc_unit/{unitcd}/archive":{"post":{"operationId":"archive_results","summary":"archive_results"}},"/api/skby/calc_unit/{unitcd}/results/{run_id}/organized":{"get":{"operationId":"get_organized_results","summary":"get_organized_results"}},"/api/skby/calc_unit/{unitcd}/node-mapping":{"get":{"operationId":"get_calc_unit_node_mapping","summary":"get_calc_unit_node_mapping"}},"/api/skby/calc_unit/{unitcd}/results":{"get":{"operationId":"list_calculation_runs","summary":"list_calculation_runs"}},"/api/skby/calc_unit/{unitcd}/results/{run_id}/qj":{"get":{"operationId":"get_run_qj","summary":"get_run_qj"}},"/api/skby/calc_unit/{unitcd}/results/{run_id}/outlet":{"get":{"operationId":"get_run_outlet","summary":"get_run_outlet"}},"/api/skby/docs/fig/{filename}":{"get":{"operationId":"get_doc_figure","summary":"get_doc_figure"}},"/api/skby/docs/{doc_name}":{"get":{"operationId":"get_doc_markdown","summary":"get_doc_markdown"}},"/api/skby/calc_unit/{unitcd}/precip/realtime":{"get":{"operationId":"get_precip_realtime","summary":"get_precip_realtime"}},"/api/skby/calc_unit/{unitcd}/flood-events":{"get":{"operationId":"get_flood_events","summary":"get_flood_events"}},"/api/skby/calc_unit/{unitcd}/precip-summary":{"get":{"operationId":"get_precip_summary","summary":"get_precip_summary"}},"/api/skby/calc_unit/{unitcd}/station-timeseries":{"get":{"operationId":"get_station_timeseries_proxy","summary":"get_station_timeseries_proxy"}},"/api/skby/calc_unit/{unitcd}/rebind-from-stations":{"post":{"operationId":"rebind_from_stations","summary":"rebind_from_stations"}},"/api/skby/calc_unit/{unitcd}/fetch-events":{"post":{"operationId":"fetch_events","summary":"fetch_events"}},"/api/skby/calc_unit/{unitcd}/confirm-events":{"post":{"operationId":"confirm_events","summary":"confirm_events"}},"/api/skby/calc_unit/{unitcd}/event/{event_id}":{"post":{"operationId":"update_event","summary":"update_event"}},"/api/skby/calc_unit/{unitcd}/event/{event_id}/deprecate":{"post":{"operationId":"deprecate_event","summary":"deprecate_event"}},"/api/skby/calc_unit/{unitcd}/event/{event_id}/restore":{"post":{"operationId":"restore_event","summary":"restore_event"}},"/api/skby/calc_unit/{unitcd}/flow-stations":{"get":{"operationId":"get_flow_stations","summary":"get_flow_stations"}},"/api/skby/calc_unit/{unitcd}/flow-timeseries":{"get":{"operationId":"get_flow_timeseries_proxy","summary":"get_flow_timeseries_proxy"}},"/api/skby/calc_unit/{unitcd}/flow-check":{"get":{"operationId":"flow_check","summary":"flow_check"}},"/api/skby/calc_unit/{unitcd}/nearest-hydro-station":{"get":{"operationId":"get_nearest_hydro_station","summary":"get_nearest_hydro_station"}}}}	f2e9ba41c679f3752b0c6fedd00d4125ca2486862a2654d1e713aaa2b0e338a6	\N	\N	skby2-api-import	2026-12-23T12:07:44.990Z	\N	\N	\N	\N
art_f3276c8784604181857cd7f8773d06fa	prj_1a36171822df45cd845e51349a3802e1	api_contract	Calibration（calc_unit_calib.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Calibration 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_unit_calib.py"},"tags":[{"name":"Calibration"}],"paths":{"/api/skby/calc_unit/{unitcd}/calibration":{"get":{"operationId":"get_calibration","summary":"get_calibration"}},"/api/skby/calc_unit/{unitcd}/calibration/eval":{"post":{"operationId":"eval_calibration","summary":"eval_calibration"}}}}	d6f8613c83209a5a12cba8136bbb5a5d46b963a0c71cdaa8004a537776ab84eb	\N	\N	skby2-api-import	2026-12-23T12:07:45.005Z	\N	\N	\N	\N
art_6ba9513934c946fc8ffb751123adee7a	prj_1a36171822df45cd845e51349a3802e1	api_contract	Diagram（calc_unit_diagram.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Diagram 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_unit_diagram.py"},"tags":[{"name":"Diagram"}],"paths":{"/api/skby/calc_unit/diagram":{"get":{"operationId":"get_unit_diagram","summary":"get_unit_diagram"}},"/api/skby/calc_unit/diagram/river-paths":{"get":{"operationId":"get_river_paths_geojson","summary":"get_river_paths_geojson"}}}}	53203a9573c0489acd6a6cac3bf8c278641ee8d28f76740a87d5fa40b7c4d34d	\N	\N	skby2-api-import	2026-12-23T12:07:45.022Z	\N	\N	\N	\N
art_b255563cfeb5416a87dacfefa134f6b8	prj_1a36171822df45cd845e51349a3802e1	api_contract	calc_unit_import（calc_unit_import.py）	1	draft	{"openapi":"3.0.0","info":{"title":"calc_unit_import 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_unit_import.py"},"tags":[{}],"paths":{"/api/skby/calc_unit/import/list-types":{"post":{"operationId":"list_types","summary":"list_types"}},"/api/skby/calc_unit/import/create-type":{"post":{"operationId":"create_type","summary":"create_type"}},"/api/skby/calc_unit/import/upload":{"post":{"operationId":"upload_params","summary":"upload_params"}},"/api/skby/calc_unit/import/confirm-type":{"post":{"operationId":"confirm_type","summary":"confirm_type"}},"/api/skby/calc_unit/import/confirm-bind":{"post":{"operationId":"confirm_bind","summary":"confirm_bind"}},"/api/skby/calc_unit/import/confirm-dir":{"post":{"operationId":"confirm_dir","summary":"confirm_dir"}},"/api/skby/calc_unit/import/finish":{"post":{"operationId":"finish_import","summary":"finish_import"}},"/api/skby/calc_unit/import/progress":{"get":{"operationId":"get_progress","summary":"get_progress"}},"/api/skby/calc_unit/import/create-task":{"post":{"operationId":"create_task","summary":"create_task"}}}}	42a452bad19e984c2c404137d3c4ee635fcacd2093d80413294122d9a0a788a1	\N	\N	skby2-api-import	2026-12-23T12:07:45.038Z	\N	\N	\N	\N
art_5408b7d3c32f4870a1fa47e401bedfa2	prj_1a36171822df45cd845e51349a3802e1	api_contract	calc_unit_shp_import（calc_unit_shp_import.py）	1	draft	{"openapi":"3.0.0","info":{"title":"calc_unit_shp_import 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_unit_shp_import.py"},"tags":[{}],"paths":{"/api/skby/calc_unit/shp-import/upload":{"post":{"operationId":"upload_shp","summary":"upload_shp"}},"/api/skby/calc_unit/shp-import/analyze":{"post":{"operationId":"analyze_shp","summary":"analyze_shp"}},"/api/skby/calc_unit/shp-import/read-fields":{"post":{"operationId":"read_shp_fields","summary":"read_shp_fields"}},"/api/skby/calc_unit/shp-import/analysis-result":{"get":{"operationId":"get_analysis_result","summary":"get_analysis_result"}},"/api/skby/calc_unit/shp-import/confirm":{"post":{"operationId":"confirm_import","summary":"confirm_import"}},"/api/skby/calc_unit/shp-import/gen-unit-geometry":{"post":{"operationId":"gen_unit_geometry","summary":"gen_unit_geometry"}}}}	6ee7ad30d1d406d84e471fedd5d987cad845d80e636a0aa1bb8aadb1dc26d46c	\N	\N	skby2-api-import	2026-12-23T12:07:45.054Z	\N	\N	\N	\N
art_a54c65e9fa8f4bcaa3777e2d5123423f	prj_1a36171822df45cd845e51349a3802e1	api_contract	VirtualTable（calc_unit_vt.py）	1	draft	{"openapi":"3.0.0","info":{"title":"VirtualTable 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calc_unit_vt.py"},"tags":[{"name":"VirtualTable"}],"paths":{"/api/skby/calc_unit/{unitcd}/virtual_tables/{file_type}":{"get":{"operationId":"get_virtual_tables","summary":"get_virtual_tables"}},"/api/skby/calc_unit/{unitcd}/virtual_table/{file_type}/{vt_name}":{"get":{"operationId":"get_virtual_table","summary":"get_virtual_table"},"put":{"operationId":"save_virtual_table","summary":"save_virtual_table"}},"/api/skby/vt-field-policy":{"get":{"operationId":"get_field_policy","summary":"get_field_policy"},"put":{"operationId":"put_field_policy","summary":"put_field_policy"}}}}	d4ec401292e553a894fa7e7661c089be65a06d89702dbc5a464b886427ca5d31	\N	\N	skby2-api-import	2026-12-23T12:07:45.070Z	\N	\N	\N	\N
art_b67bf7bc419c4629b1da98b316576a5f	prj_1a36171822df45cd845e51349a3802e1	api_contract	calibration（calibration.py）	1	draft	{"openapi":"3.0.0","info":{"title":"calibration 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/calibration.py"},"tags":[{}],"paths":{"/api/skby/calibration/start":{"post":{"operationId":"api_start_calibration","summary":"api_start_calibration"}},"/api/skby/calibration/status":{"get":{"operationId":"api_calibration_status","summary":"api_calibration_status"}},"/api/skby/calibration/stop":{"post":{"operationId":"api_stop_calibration","summary":"api_stop_calibration"}},"/api/skby/calibration/feedback":{"post":{"operationId":"api_submit_feedback","summary":"api_submit_feedback"}},"/api/skby/calibration/feedback/list":{"get":{"operationId":"api_list_feedback","summary":"api_list_feedback"}},"/api/skby/calibration/history":{"get":{"operationId":"api_calibration_history","summary":"api_calibration_history"}},"/api/skby/calibration/constraints":{"get":{"operationId":"api_list_constraints","summary":"api_list_constraints"}}}}	5d1561d904ba0214b2a81f40c87864b34dcfe75f9679dfc428231ed7fa854f9f	\N	\N	skby2-api-import	2026-12-23T12:07:45.086Z	\N	\N	\N	\N
art_b822da594eb34bc7b3a37ab72fd9cf96	prj_1a36171822df45cd845e51349a3802e1	api_contract	Core（core.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Core 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/core.py"},"tags":[{"name":"Core"}],"paths":{"/api/skby/core/me":{"get":{"operationId":"me","summary":"me"}},"/api/skby/core/meta":{"get":{"operationId":"meta","summary":"meta"}},"/api/skby/core/principals":{"get":{"operationId":"list_principals","summary":"list_principals"},"post":{"operationId":"create_principal","summary":"create_principal"}},"/api/skby/core/principals/{pid}":{"put":{"operationId":"update_principal","summary":"update_principal"}},"/api/skby/core/resources":{"get":{"operationId":"list_resources","summary":"list_resources"},"post":{"operationId":"create_resource","summary":"create_resource"}},"/api/skby/core/resources/{rid}":{"get":{"operationId":"get_resource","summary":"get_resource"},"put":{"operationId":"update_resource","summary":"update_resource"}},"/api/skby/core/resources/{rid}/children":{"get":{"operationId":"children","summary":"children"}},"/api/skby/core/resources/{rid}/tree":{"get":{"operationId":"tree","summary":"tree"}},"/api/skby/core/resources/{rid}/publish":{"post":{"operationId":"publish","summary":"publish"}},"/api/skby/core/resources/{rid}/fork":{"post":{"operationId":"fork","summary":"fork"}},"/api/skby/core/resources/{rid}/archive":{"post":{"operationId":"archive","summary":"archive"}},"/api/skby/core/resources/{rid}/grants":{"get":{"operationId":"list_grants","summary":"list_grants"},"post":{"operationId":"add_grant","summary":"add_grant"}},"/api/skby/core/grants/{gid}":{"delete":{"operationId":"delete_grant","summary":"delete_grant"}},"/api/skby/core/capabilities":{"get":{"operationId":"get_capabilities","summary":"get_capabilities"}},"/api/skby/core/audit":{"get":{"operationId":"audit","summary":"audit"}},"/api/skby/core/audit/page":{"get":{"operationId":"audit_page","summary":"audit_page"}}}}	48fb5b270acfacc688478476afb7833474c173ef80654db2454fed6362ae5d8c	\N	\N	skby2-api-import	2026-12-23T12:07:45.102Z	\N	\N	\N	\N
art_3a4498b21cd64c81afac79be7b385095	prj_1a36171822df45cd845e51349a3802e1	api_contract	数据诊断（data_diag.py）	1	draft	{"openapi":"3.0.0","info":{"title":"数据诊断 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/data_diag.py"},"tags":[{"name":"数据诊断"}],"paths":{"/api/skby/data-diag/verify/rules":{"get":{"operationId":"verify_rules","summary":"verify_rules"}},"/api/skby/data-diag/verify/types":{"get":{"operationId":"verify_types","summary":"verify_types"}},"/api/skby/data-diag/verify/unit/{unitcd}":{"get":{"operationId":"verify_one_unit","summary":"verify_one_unit"}},"/api/skby/data-diag/verify/summary":{"get":{"operationId":"verify_summary","summary":"verify_summary"}}}}	563202202db268a62cb55919d4ed4661a2561c5facf7f5cba808228d31c727c8	\N	\N	skby2-api-import	2026-12-23T12:07:45.118Z	\N	\N	\N	\N
art_0dd9940bb7f74aa3b52be9961362adc6	prj_1a36171822df45cd845e51349a3802e1	api_contract	数据导入导出（data_io.py）	1	draft	{"openapi":"3.0.0","info":{"title":"数据导入导出 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/data_io.py"},"tags":[{"name":"数据导入导出"}],"paths":{"/api/skby/data-io/import-params":{"post":{"operationId":"import_params","summary":"import_params"}},"/api/skby/data-io/export":{"get":{"operationId":"export_unit","summary":"export_unit"}},"/api/skby/data-io/export-batch":{"post":{"operationId":"export_batch","summary":"export_batch"}},"/api/skby/data-io/export-plan/{plancd}":{"get":{"operationId":"export_plan","summary":"export_plan"}},"/api/skby/data-io/units":{"get":{"operationId":"list_units","summary":"list_units"}},"/api/skby/data-io/unit/{unitcd}/tables":{"get":{"operationId":"unit_tables","summary":"unit_tables"}},"/api/skby/data-io/unit/{unitcd}/table/{table_name}":{"get":{"operationId":"unit_table_data","summary":"unit_table_data"}},"/api/skby/data-io/export-events":{"post":{"operationId":"export_events","summary":"export_events"}},"/api/skby/data-io/export-wata":{"get":{"operationId":"export_wata","summary":"export_wata"}}}}	79a2627a4b17703802c1ad243f89ba17becac47cfcf060863f9f722224234dae	\N	\N	skby2-api-import	2026-12-23T12:07:45.134Z	\N	\N	\N	\N
art_dd183bd5f7014489afdb7af92ed3b512	prj_1a36171822df45cd845e51349a3802e1	api_contract	数据管理（data_mgmt.py）	1	draft	{"openapi":"3.0.0","info":{"title":"数据管理 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/data_mgmt.py"},"tags":[{"name":"数据管理"}],"paths":{"/api/skby/data-mgmt/db-stats":{"get":{"operationId":"db_stats","summary":"db_stats"}},"/api/skby/data-mgmt/table/{table_name}":{"get":{"operationId":"table_data","summary":"table_data"}},"/api/skby/data-mgmt/params/{unitcd}":{"get":{"operationId":"params_content","summary":"params_content"}},"/api/skby/data-mgmt/scripts":{"get":{"operationId":"scripts_registry","summary":"scripts_registry"}}}}	16326b4f90b257425eee8ba428fafc71f1a1d177edad037e5bd64faecfa55365	\N	\N	skby2-api-import	2026-12-23T12:07:45.150Z	\N	\N	\N	\N
art_02884523cd424d4da0528b810b6a39c0	prj_1a36171822df45cd845e51349a3802e1	api_contract	数据工具（data_tools.py）	1	draft	{"openapi":"3.0.0","info":{"title":"数据工具 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/data_tools.py"},"tags":[{"name":"数据工具"}],"paths":{"/api/skby/data-tools/sync-wata-bind":{"post":{"operationId":"sync_wata_bind","summary":"sync_wata_bind"}},"/api/skby/data-tools/sync-upstream":{"post":{"operationId":"sync_upstream","summary":"sync_upstream"}},"/api/skby/data-tools/import-design-flood":{"post":{"operationId":"import_design_flood","summary":"import_design_flood"}},"/api/skby/data-tools/import-updown":{"post":{"operationId":"import_updown","summary":"import_updown"}},"/api/skby/data-tools/refresh-river-paths":{"post":{"operationId":"refresh_river_paths","summary":"refresh_river_paths"}},"/api/skby/data-tools/river-path-stats":{"get":{"operationId":"river_path_stats","summary":"river_path_stats"}}}}	90bd2e965c678988c5d4081ad45564f76d9c110550722ef1560dba6afb37d1ee	\N	\N	skby2-api-import	2026-12-23T12:07:45.167Z	\N	\N	\N	\N
art_04d387be62424de18455a0192bf54c0c	prj_1a36171822df45cd845e51349a3802e1	api_contract	DesignFlood（design_flood.py）	1	draft	{"openapi":"3.0.0","info":{"title":"DesignFlood 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/design_flood.py"},"tags":[{"name":"DesignFlood"}],"paths":{"/api/skby/design-flood/risk-config":{"get":{"operationId":"risk_config","summary":"risk_config"},"put":{"operationId":"save_risk_config","summary":"save_risk_config"}},"/api/skby/design-flood/status":{"get":{"operationId":"status","summary":"status"}},"/api/skby/design-flood/levels":{"get":{"operationId":"levels","summary":"levels"}},"/api/skby/design-flood/import":{"post":{"operationId":"import_flood","summary":"import_flood"}},"/api/skby/design-flood/repair-risk":{"post":{"operationId":"repair_risk","summary":"repair_risk"}}}}	7d809dde447ffd191e933d81807ea5beb706980542ada9960186f5c48aa5ec27	\N	\N	skby2-api-import	2026-12-23T12:07:45.183Z	\N	\N	\N	\N
art_4bef770a9bb7418b98249e7c95dd2ce7	prj_1a36171822df45cd845e51349a3802e1	api_contract	数据诊断 · 插件（diag_plugins.py）	1	draft	{"openapi":"3.0.0","info":{"title":"数据诊断 · 插件 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/diag_plugins.py"},"tags":[{"name":"数据诊断 · 插件"}],"paths":{"/api/skby/data-diag/plugins":{"get":{"operationId":"list_plugins","summary":"list_plugins"}},"/api/skby/data-diag/plugins/scopes":{"get":{"operationId":"plugin_scopes","summary":"plugin_scopes"}},"/api/skby/data-diag/plugins/units":{"get":{"operationId":"plugin_units","summary":"plugin_units"}},"/api/skby/data-diag/plugins/template":{"get":{"operationId":"plugin_template","summary":"plugin_template"}},"/api/skby/data-diag/plugins/upload":{"post":{"operationId":"upload_plugin","summary":"upload_plugin"}},"/api/skby/data-diag/plugins/{plugin_id}/enabled":{"post":{"operationId":"set_plugin_enabled","summary":"set_plugin_enabled"}},"/api/skby/data-diag/plugins/{plugin_id}":{"delete":{"operationId":"delete_plugin","summary":"delete_plugin"}},"/api/skby/data-diag/plugins/{plugin_id}/source":{"get":{"operationId":"plugin_source","summary":"plugin_source"}},"/api/skby/data-diag/plugins/{plugin_id}/describe":{"get":{"operationId":"plugin_describe","summary":"plugin_describe"}},"/api/skby/data-diag/plugins/{plugin_id}/test":{"post":{"operationId":"test_plugin","summary":"test_plugin"}},"/api/skby/data-diag/plugins/unit/{unitcd}":{"get":{"operationId":"diagnose_one_unit","summary":"diagnose_one_unit"}},"/api/skby/data-diag/plugins/run":{"post":{"operationId":"run_plugins","summary":"run_plugins"}},"/api/skby/data-diag/plugins/jobs":{"get":{"operationId":"job_list","summary":"job_list"}},"/api/skby/data-diag/plugins/jobs/{job_id}":{"get":{"operationId":"job_status","summary":"job_status"}},"/api/skby/data-diag/plugins/jobs/{job_id}/result":{"get":{"operationId":"job_result","summary":"job_result"}},"/api/skby/data-diag/plugins/history":{"get":{"operationId":"history_list","summary":"history_list"}},"/api/skby/data-diag/plugins/history/units/{unitcd}":{"get":{"operationId":"history_unit","summary":"history_unit"}},"/api/skby/data-diag/plugins/history/query":{"get":{"operationId":"history_query","summary":"history_query"}}}}	773d932eeaacb161b15f92ee9a9e785d861d37b9854108d2ebbb1712b382c413	\N	\N	skby2-api-import	2026-12-23T12:07:45.199Z	\N	\N	\N	\N
art_76f5a239c2bf4b0791c2c418ede9a912	prj_1a36171822df45cd845e51349a3802e1	api_contract	Engineering（engineering.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Engineering 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/engineering.py"},"tags":[{"name":"Engineering"}],"paths":{"/api/skby/engineering":{"get":{"operationId":"list_engineering","summary":"list_engineering"},"post":{"operationId":"create_engineering","summary":"create_engineering"}},"/api/skby/engineering/{engcd}":{"get":{"operationId":"get_engineering","summary":"get_engineering"},"put":{"operationId":"update_engineering","summary":"update_engineering"},"delete":{"operationId":"delete_engineering","summary":"delete_engineering"}},"/api/skby/engineering/presets/city":{"post":{"operationId":"preset_city_engineering","summary":"preset_city_engineering"}}}}	04658b2273fa05d741a107ffdd1b23396f13e4466fa641a292bc882f960bee5b	\N	\N	skby2-api-import	2026-12-23T12:07:45.215Z	\N	\N	\N	\N
art_45476359ef3e499aa0e925e502832157	prj_1a36171822df45cd845e51349a3802e1	api_contract	Geo（geo.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Geo 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/geo.py"},"tags":[{"name":"Geo"}],"paths":{"/api/skby/skua/bbox":{"get":{"operationId":"get_skua_bbox","summary":"get_skua_bbox"}},"/api/skby/precip/bbox":{"get":{"operationId":"get_precip_bbox","summary":"get_precip_bbox"}},"/api/skby/hydro/bbox":{"get":{"operationId":"get_hydro_bbox","summary":"get_hydro_bbox"}}}}	2ace226a7590c889ab909715c4f446e1125f9600b12636bc01a17f0b45e2e6cb	\N	\N	skby2-api-import	2026-12-23T12:07:45.231Z	\N	\N	\N	\N
art_7a266afafc374112a00dd6b0833504f0	prj_1a36171822df45cd845e51349a3802e1	api_contract	时空变源集成（integration.py）	1	draft	{"openapi":"3.0.0","info":{"title":"时空变源集成 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/integration.py"},"tags":[{"name":"时空变源集成"}],"paths":{"/api/skby/integration/models":{"get":{"operationId":"list_models","summary":"list_models"}},"/api/skby/integration/results":{"get":{"operationId":"list_results","summary":"list_results"}},"/api/skby/integration/{model}/scope":{"get":{"operationId":"resolve_scope_endpoint","summary":"resolve_scope_endpoint"}},"/api/skby/integration/{model}/schemes":{"get":{"operationId":"list_schemes","summary":"list_schemes"},"post":{"operationId":"create_scheme","summary":"create_scheme"}},"/api/skby/integration/{model}/schemes/{scheme_id}":{"get":{"operationId":"get_scheme","summary":"get_scheme"},"put":{"operationId":"update_scheme","summary":"update_scheme"},"delete":{"operationId":"delete_scheme","summary":"delete_scheme"}},"/api/skby/integration/{model}/jobs":{"get":{"operationId":"list_jobs","summary":"list_jobs"},"post":{"operationId":"create_job","summary":"create_job"}},"/api/skby/integration/{model}/jobs/{job_id}":{"get":{"operationId":"get_job","summary":"get_job"},"put":{"operationId":"update_job","summary":"update_job"},"delete":{"operationId":"delete_job","summary":"delete_job"}},"/api/skby/integration/{model}/jobs/add-trial":{"post":{"operationId":"add_trial_job","summary":"add_trial_job"}},"/api/skby/integration/{model}/scheme/materialize":{"post":{"operationId":"materialize_scheme","summary":"materialize_scheme"}},"/api/skby/integration/{model}/precip-coverage":{"get":{"operationId":"precip_coverage","summary":"precip_coverage"}},"/api/skby/integration/{model}/{unitcd}/precip-binding":{"get":{"operationId":"get_precip_binding","summary":"get_precip_binding"},"put":{"operationId":"put_precip_binding","summary":"put_precip_binding"}}}}	38c3e57bd53d57ca53d61b682711474d8110f0910c8cfb71505c99184393808d	\N	\N	skby2-api-import	2026-12-23T12:07:45.246Z	\N	\N	\N	\N
art_d3d5faab7b5e408c851d390e86366fb2	prj_1a36171822df45cd845e51349a3802e1	api_contract	layers（layers.py）	1	draft	{"openapi":"3.0.0","info":{"title":"layers 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/layers.py"},"tags":[{}],"paths":{"/api/skby/layers":{"get":{"operationId":"list_layers","summary":"list_layers"}},"/api/skby/layers/index":{"get":{"operationId":"layers_index","summary":"layers_index"}},"/api/skby/layers/{layer_id}":{"get":{"operationId":"get_layer_data","summary":"get_layer_data"}}}}	6ac7541f15ead7796327fe76ac4127575667e1ab90e0b281ae0b3f6fe6670f58	\N	\N	skby2-api-import	2026-12-23T12:07:45.262Z	\N	\N	\N	\N
art_d26dcce5e9e349dd8faccc443ee8e329	prj_1a36171822df45cd845e51349a3802e1	api_contract	Maintenance（maintenance.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Maintenance 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/maintenance.py"},"tags":[{"name":"Maintenance"}],"paths":{"/api/skby/maintenance/plan-runs":{"get":{"operationId":"plan_runs","summary":"plan_runs"}},"/api/skby/maintenance/unit-plan-dirs":{"get":{"operationId":"unit_plan_dirs","summary":"unit_plan_dirs"}},"/api/skby/maintenance/plan-runs/report":{"post":{"operationId":"plan_runs_report","summary":"plan_runs_report"}}}}	06681a995521998a90432cf4c476bec712abd08d8a46a6fb81c72de50a28e011	\N	\N	skby2-api-import	2026-12-23T12:07:45.278Z	\N	\N	\N	\N
art_0e01e0332a14405591a1d9530545365a	prj_1a36171822df45cd845e51349a3802e1	api_contract	MapLayers（map_layers.py）	1	draft	{"openapi":"3.0.0","info":{"title":"MapLayers 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/map_layers.py"},"tags":[{"name":"MapLayers"}],"paths":{"/api/skby/map-layers":{"get":{"operationId":"list_map_layers","summary":"list_map_layers"}},"/api/skby/map-layers/{layer_id}":{"put":{"operationId":"update_map_layer","summary":"update_map_layer"}}}}	a82d2dc96b9c70a5ea75be903e16c9d092e888a938bb23b937d1e5c91ea4def3	\N	\N	skby2-api-import	2026-12-23T12:07:45.295Z	\N	\N	\N	\N
art_d4804513910e417a84351d259346bd5e	prj_1a36171822df45cd845e51349a3802e1	api_contract	ModelIO（model_io.py）	1	draft	{"openapi":"3.0.0","info":{"title":"ModelIO 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/model_io.py"},"tags":[{"name":"ModelIO"}],"paths":{"/api/skby/model_io":{"get":{"operationId":"list_profiles","summary":"list_profiles"},"post":{"operationId":"create_profile","summary":"create_profile"}},"/api/skby/model_io/options":{"get":{"operationId":"options","summary":"options"}},"/api/skby/model_io/runs/{runid}":{"get":{"operationId":"get_run","summary":"get_run"}},"/api/skby/model_io/{modelcd}":{"get":{"operationId":"get_profile","summary":"get_profile"},"put":{"operationId":"update_profile","summary":"update_profile"},"delete":{"operationId":"delete_profile","summary":"delete_profile"}},"/api/skby/model_io/{modelcd}/run":{"post":{"operationId":"run_model","summary":"run_model"}}}}	eae4bd2e99d70bfffa2016615609d6655485e933c147bab4a5791b9a53cd2144	\N	\N	skby2-api-import	2026-12-23T12:07:45.310Z	\N	\N	\N	\N
art_526df530bc0a43ee948d6d57edbbb571	prj_1a36171822df45cd845e51349a3802e1	api_contract	param_schema（param_schema.py）	1	draft	{"openapi":"3.0.0","info":{"title":"param_schema 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/param_schema.py"},"tags":[{}],"paths":{"/api/skby/param_schema/create":{"post":{"operationId":"api_create_schema","summary":"api_create_schema"}},"/api/skby/param_schema/list":{"get":{"operationId":"api_list_schemas","summary":"api_list_schemas"}},"/api/skby/param_schema/{schema_id}":{"get":{"operationId":"api_get_schema","summary":"api_get_schema"},"put":{"operationId":"api_update_schema","summary":"api_update_schema"},"delete":{"operationId":"api_delete_schema","summary":"api_delete_schema"}},"/api/skby/param_schema/{schema_id}/copy":{"post":{"operationId":"api_copy_schema","summary":"api_copy_schema"}},"/api/skby/param_schema/{schema_id}/run":{"post":{"operationId":"api_run_schema","summary":"api_run_schema"}},"/api/skby/param_schema/compare":{"post":{"operationId":"api_compare_schemas","summary":"api_compare_schemas"}},"/api/skby/param_schema/{schema_id}/result":{"get":{"operationId":"api_get_schema_result","summary":"api_get_schema_result"}}}}	42dcb44372c218a8e146a616a5b1e736c2608e79901eb075f426cb9e3f7c0445	\N	\N	skby2-api-import	2026-12-23T12:07:45.326Z	\N	\N	\N	\N
art_0ecb337e4595463381304c6071fd369e	prj_1a36171822df45cd845e51349a3802e1	api_contract	PlansV2（plans_v2.py）	1	draft	{"openapi":"3.0.0","info":{"title":"PlansV2 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/plans_v2.py"},"tags":[{"name":"PlansV2"}],"paths":{"/api/skby/plans_v2/{plancd}/materialize":{"post":{"operationId":"materialize","summary":"materialize"}},"/api/skby/plans_v2/tree":{"get":{"operationId":"tree","summary":"tree"}},"/api/skby/plans_v2/{plancd}":{"get":{"operationId":"detail","summary":"detail"}},"/api/skby/plans_v2":{"post":{"operationId":"create","summary":"create"}},"/api/skby/plans_v2/{plancd}/children":{"post":{"operationId":"create_child","summary":"create_child"}},"/api/skby/plans_v2/{plancd}/config":{"put":{"operationId":"update_config","summary":"update_config"}},"/api/skby/plans_v2/{plancd}/publish":{"post":{"operationId":"publish","summary":"publish"}},"/api/skby/plans_v2/{plancd}/fork":{"post":{"operationId":"fork","summary":"fork"}},"/api/skby/plans_v2/import_legacy":{"post":{"operationId":"import_legacy","summary":"import_legacy"}},"/api/skby/plans_v2/{plancd}/runs/{runid}/stop":{"post":{"operationId":"stop_plan_run","summary":"stop_plan_run"}},"/api/skby/plans_v2/{plancd}/run":{"post":{"operationId":"run_plan","summary":"run_plan"}}}}	6e816f851ba8b3c3a3c4b716d27030f26aeeb13b18f6568c47c0a040a0ea9bfd	\N	\N	skby2-api-import	2026-12-23T12:07:45.342Z	\N	\N	\N	\N
art_73e2548a087d4a79a8c14ee9f926286a	prj_1a36171822df45cd845e51349a3802e1	api_contract	rainfall_calc（rainfall_calc.py）	1	draft	{"openapi":"3.0.0","info":{"title":"rainfall_calc 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/rainfall_calc.py"},"tags":[{}],"paths":{"/api/skby/simulation/calc-by-rainfall":{"post":{"operationId":"api_calc_by_rainfall","summary":"api_calc_by_rainfall"}},"/api/skby/simulation/calc-by-assign":{"post":{"operationId":"api_calc_by_assign","summary":"api_calc_by_assign"}}}}	49093de00cf023aa08fd08c650f0d71a3494b485c447526a96e75dc4979f7f5b	\N	\N	skby2-api-import	2026-12-23T12:07:45.358Z	\N	\N	\N	\N
art_2ab56f1ccbb8426ab35e0256a6151d2e	prj_1a36171822df45cd845e51349a3802e1	api_contract	RatingCurve（rating_curve.py）	1	draft	{"openapi":"3.0.0","info":{"title":"RatingCurve 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/rating_curve.py"},"tags":[{"name":"RatingCurve"}],"paths":{"/api/skby/rating_curves":{"get":{"operationId":"list_curves","summary":"list_curves"},"post":{"operationId":"create_curve","summary":"create_curve"}},"/api/skby/rating_curves/resolve":{"get":{"operationId":"resolve_curve_api","summary":"resolve_curve_api"}},"/api/skby/rating_curves/convert":{"post":{"operationId":"convert_api","summary":"convert_api"}},"/api/skby/rating_curves/{curvecode}":{"get":{"operationId":"get_curve","summary":"get_curve"},"put":{"operationId":"update_curve","summary":"update_curve"},"delete":{"operationId":"delete_curve","summary":"delete_curve"}}}}	5191907e26bfecb47e7aeb39a218c55ef26af2c360c26157cf41e0a90694797c	\N	\N	skby2-api-import	2026-12-23T12:07:45.374Z	\N	\N	\N	\N
art_459bc549fd774647b073ad7c7810f0f3	prj_1a36171822df45cd845e51349a3802e1	api_contract	ResObs（resobs.py）	1	draft	{"openapi":"3.0.0","info":{"title":"ResObs 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/resobs.py"},"tags":[{"name":"ResObs"}],"paths":{"/api/skby/calc_unit/{unitcd}/resobs/binding":{"get":{"operationId":"get_resobs_binding","summary":"get_resobs_binding"}},"/api/skby/calc_unit/{unitcd}/resobs/timebase":{"get":{"operationId":"get_resobs_timebase","summary":"get_resobs_timebase"}},"/api/skby/calc_unit/{unitcd}/resobs/channels":{"get":{"operationId":"get_resobs_channels","summary":"get_resobs_channels"}},"/api/skby/calc_unit/{unitcd}/resobs":{"get":{"operationId":"get_resobs","summary":"get_resobs"},"put":{"operationId":"put_resobs","summary":"put_resobs"}},"/api/skby/calc_unit/{unitcd}/resobs/from-station":{"post":{"operationId":"resobs_from_station","summary":"resobs_from_station"}},"/api/skby/calc_unit/{unitcd}/resobs/from-nearest-station":{"post":{"operationId":"resobs_from_nearest_station","summary":"resobs_from_nearest_station"}},"/api/skby/calc_unit/{unitcd}/resobs/bind-station":{"post":{"operationId":"resobs_bind_station","summary":"resobs_bind_station"}},"/api/skby/calc_unit/{unitcd}/resobs/bind-series":{"post":{"operationId":"resobs_bind_series","summary":"resobs_bind_series"}}}}	39fdb26d70df8156b3aea98ef17811468ae65be44ac542463a1bde4f8a1a8c97	\N	\N	skby2-api-import	2026-12-23T12:07:45.389Z	\N	\N	\N	\N
art_79166b4a66a8484ba88eb100bd907d16	prj_1a36171822df45cd845e51349a3802e1	api_contract	ResultsV2（results_v2.py）	1	draft	{"openapi":"3.0.0","info":{"title":"ResultsV2 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/results_v2.py"},"tags":[{"name":"ResultsV2"}],"paths":{"/api/skby/runs_v2":{"post":{"operationId":"create","summary":"create"},"get":{"operationId":"list_","summary":"list_"}},"/api/skby/runs_v2/{runid}":{"get":{"operationId":"detail","summary":"detail"}},"/api/skby/runs_v2/{runid}/datasets":{"post":{"operationId":"add_dataset","summary":"add_dataset"},"get":{"operationId":"datasets","summary":"datasets"}},"/api/skby/datasets/{datasetid}":{"get":{"operationId":"dataset_detail","summary":"dataset_detail"}},"/api/skby/datasets/{datasetid}/series":{"get":{"operationId":"dataset_series","summary":"dataset_series"}},"/api/skby/datasets/compare":{"post":{"operationId":"dataset_compare","summary":"dataset_compare"}}}}	d32176e2bdf650cfb7b37dc3b863cd28e6f807727cd56d7b360e7e2f29f95f0a	\N	\N	skby2-api-import	2026-12-23T12:07:45.405Z	\N	\N	\N	\N
art_b24538cdb9104b8b9aa290f9062d4a29	prj_1a36171822df45cd845e51349a3802e1	api_contract	river_map（river_map.py）	1	draft	{"openapi":"3.0.0","info":{"title":"river_map 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/river_map.py"},"tags":[{}],"paths":{"/api/skby/river-map/{unitcd}/rivers":{"get":{"operationId":"river_map_rivers","summary":"river_map_rivers"}},"/api/skby/river-map/{unitcd}/nodes":{"get":{"operationId":"river_map_nodes","summary":"river_map_nodes"}},"/api/skby/river-map/{unitcd}/upstream":{"get":{"operationId":"river_map_upstream","summary":"river_map_upstream"}},"/api/skby/river-map/{unitcd}/hydro":{"get":{"operationId":"river_map_hydro","summary":"river_map_hydro"}},"/api/skby/river-map/{unitcd}/rainfall":{"get":{"operationId":"river_map_rainfall","summary":"river_map_rainfall"}}}}	7b11e507a68b408bf4716de81f1515d00e3d07ce5aee65b54b0555c005e2468b	\N	\N	skby2-api-import	2026-12-23T12:07:45.420Z	\N	\N	\N	\N
art_fb05d368b466410f97478a8cdbf520b4	prj_1a36171822df45cd845e51349a3802e1	api_contract	scenario（scenario.py）	1	draft	{"openapi":"3.0.0","info":{"title":"scenario 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/scenario.py"},"tags":[{}],"paths":{"/api/skby/events":{"get":{"operationId":"api_list_events","summary":"api_list_events"},"post":{"operationId":"api_create_event","summary":"api_create_event"}},"/api/skby/events/{event_id}":{"get":{"operationId":"api_get_event","summary":"api_get_event"},"put":{"operationId":"api_update_event","summary":"api_update_event"},"delete":{"operationId":"api_delete_event","summary":"api_delete_event"}},"/api/skby/events/{event_id}/scenarios":{"get":{"operationId":"api_list_scenarios","summary":"api_list_scenarios"}},"/api/skby/scenarios":{"post":{"operationId":"api_create_scenario","summary":"api_create_scenario"}},"/api/skby/scenarios/{scenario_id}":{"get":{"operationId":"api_get_scenario","summary":"api_get_scenario"},"put":{"operationId":"api_update_scenario","summary":"api_update_scenario"},"delete":{"operationId":"api_delete_scenario","summary":"api_delete_scenario"}},"/api/skby/scenarios/{scenario_id}/start":{"post":{"operationId":"api_start_scenario","summary":"api_start_scenario"}},"/api/skby/scenarios/{scenario_id}/stop":{"post":{"operationId":"api_stop_scenario","summary":"api_stop_scenario"}},"/api/skby/scenarios/{scenario_id}/status":{"get":{"operationId":"api_scenario_status","summary":"api_scenario_status"}},"/api/skby/scenarios/{scenario_id}/result":{"get":{"operationId":"api_scenario_result","summary":"api_scenario_result"}},"/api/skby/scenarios/compare":{"post":{"operationId":"api_compare_scenarios","summary":"api_compare_scenarios"}},"/api/skby/scenario-upstream/nodes":{"get":{"operationId":"api_scenario_upstream_nodes","summary":"api_scenario_upstream_nodes"}},"/api/skby/scenario-upstream/stations":{"get":{"operationId":"api_scenario_upstream_stations","summary":"api_scenario_upstream_stations"}}}}	06fa6aa4bc1e4ef1e81217b0d300cb064c85d6fe2e2c2923f57ed5fe5ebc0ba2	\N	\N	skby2-api-import	2026-12-23T12:07:45.436Z	\N	\N	\N	\N
art_9df629e72c194ba799c9d35bdb321c90	prj_1a36171822df45cd845e51349a3802e1	api_contract	sensitivity（sensitivity.py）	1	draft	{"openapi":"3.0.0","info":{"title":"sensitivity 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/sensitivity.py"},"tags":[{}],"paths":{"/api/skby/sensitivity/params":{"get":{"operationId":"api_get_sensitivity_params","summary":"api_get_sensitivity_params"}},"/api/skby/sensitivity/start":{"post":{"operationId":"api_start_sensitivity","summary":"api_start_sensitivity"}},"/api/skby/sensitivity/status":{"get":{"operationId":"api_sensitivity_status","summary":"api_sensitivity_status"}}}}	72ebf299b4c35502deab2f1e0828aef27dd9f87f687114697e26c1bf36d99637	\N	\N	skby2-api-import	2026-12-23T12:07:45.451Z	\N	\N	\N	\N
art_b3d0a230b1cf454c9112f2f2392e854f	prj_1a36171822df45cd845e51349a3802e1	api_contract	simu_task（simu_task.py）	1	draft	{"openapi":"3.0.0","info":{"title":"simu_task 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/simu_task.py"},"tags":[{}],"paths":{"/api/skby/simu/task/fetch":{"post":{"operationId":"task_fetch","summary":"task_fetch"}},"/api/skby/simu/task/dashboard":{"post":{"operationId":"task_dashboard","summary":"task_dashboard"}},"/api/skby/simu/task/save":{"post":{"operationId":"task_save","summary":"task_save"}},"/api/skby/simu/task/update":{"post":{"operationId":"task_update","summary":"task_update"}},"/api/skby/simu/task/remove":{"post":{"operationId":"task_remove","summary":"task_remove"}},"/api/skby/simu/task/toggle":{"post":{"operationId":"task_toggle","summary":"task_toggle"}},"/api/skby/simu/task/group/fetch":{"post":{"operationId":"group_fetch","summary":"group_fetch"}},"/api/skby/simu/task/group/save":{"post":{"operationId":"group_save","summary":"group_save"}},"/api/skby/simu/batch/fetch":{"post":{"operationId":"batch_fetch","summary":"batch_fetch"}},"/api/skby/simu/batch/run":{"post":{"operationId":"batch_run","summary":"batch_run"}},"/api/skby/simu/batch/{fsbid}/overview":{"get":{"operationId":"batch_overview","summary":"batch_overview"}},"/api/skby/simu/proto/version":{"get":{"operationId":"proto_version","summary":"proto_version"}},"/api/skby/simu/proto/regenerate":{"post":{"operationId":"regen_proto","summary":"regen_proto"}}}}	f8d0176af50cd790550687f27191f50e6228545709a1f30d243de571646aecb6	\N	\N	skby2-api-import	2026-12-23T12:07:45.467Z	\N	\N	\N	\N
art_009d98bddeca46a49e8e13f93d46cd86	prj_1a36171822df45cd845e51349a3802e1	api_contract	Stations（stations.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Stations 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/stations.py"},"tags":[{"name":"Stations"}],"paths":{"/api/skby/stations":{"get":{"operationId":"list_stations","summary":"list_stations"}},"/api/skby/stations/nearby":{"get":{"operationId":"nearby_stations","summary":"nearby_stations"}},"/api/skby/stations/unified":{"get":{"operationId":"get_unified_stations","summary":"get_unified_stations"}},"/api/skby/stations/{stcd}":{"get":{"operationId":"get_station_by_stcd","summary":"get_station_by_stcd"}}}}	c19a1cc402c3ef26a06a6d8d1a600bd4312531e73a90dfbf87706b33d6c8728d	\N	\N	skby2-api-import	2026-12-23T12:07:45.482Z	\N	\N	\N	\N
art_728446856e554f5889a86c72f9d37346	prj_1a36171822df45cd845e51349a3802e1	api_contract	VectorTiles（tiles.py）	1	draft	{"openapi":"3.0.0","info":{"title":"VectorTiles 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/tiles.py"},"tags":[{"name":"VectorTiles"}],"paths":{"/api/skby/tiles/fullxj/{z}/{x}/{y}.pbf":{"get":{"operationId":"get_fullxj_tile","summary":"get_fullxj_tile"}}}}	94d1b4c853122e20918ab61093b891bda5e98536ad874b757eee2be72f4fe452	\N	\N	skby2-api-import	2026-12-23T12:07:45.497Z	\N	\N	\N	\N
art_7fd25d376a6c4d93b9916c8750094ba1	prj_1a36171822df45cd845e51349a3802e1	api_contract	Tools（tools.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Tools 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/tools.py"},"tags":[{"name":"Tools"}],"paths":{"/api/skby/tools/bind-rain-stations":{"post":{"operationId":"api_bind_rain_stations","summary":"api_bind_rain_stations"}},"/api/skby/tools/validate-params":{"post":{"operationId":"api_validate_params","summary":"api_validate_params"}}}}	df5c28c13d7ff72ce073664d078a2e32591cb03f7806306d85098b3b34d3b11b	\N	\N	skby2-api-import	2026-12-23T12:07:45.514Z	\N	\N	\N	\N
art_7e18e4e2e7c94fc1b7c42dbe50ecc423	prj_1a36171822df45cd845e51349a3802e1	api_contract	Topology（topology.py）	1	draft	{"openapi":"3.0.0","info":{"title":"Topology 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/topology.py"},"tags":[{"name":"Topology"}],"paths":{"/api/skby/topology/query":{"get":{"operationId":"query_topology","summary":"query_topology"}},"/api/skby/topology/neighbors/{wscd}":{"get":{"operationId":"get_neighbors","summary":"get_neighbors"}}}}	8906909885990e59ddc2477f0f69099710246bf9905235d9cf1213bc721ca033	\N	\N	skby2-api-import	2026-12-23T12:07:45.530Z	\N	\N	\N	\N
art_5ec0843739d0414c91ec50681241d6a3	prj_1a36171822df45cd845e51349a3802e1	api_contract	单元运维（unitops.py）	1	draft	{"openapi":"3.0.0","info":{"title":"单元运维 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/unitops.py"},"tags":[{"name":"单元运维"}],"paths":{"/api/skby/unitops/plugins":{"get":{"operationId":"list_plugins","summary":"list_plugins"}},"/api/skby/unitops/plugins/{plugin_id}/describe":{"get":{"operationId":"plugin_describe","summary":"plugin_describe"}},"/api/skby/unitops/scopes":{"get":{"operationId":"get_scopes","summary":"get_scopes"}},"/api/skby/unitops/units":{"get":{"operationId":"get_units","summary":"get_units"}},"/api/skby/unitops/preview":{"post":{"operationId":"preview","summary":"preview"}},"/api/skby/unitops/run":{"post":{"operationId":"run_plugins","summary":"run_plugins"}},"/api/skby/unitops/jobs":{"get":{"operationId":"job_list","summary":"job_list"}},"/api/skby/unitops/jobs/{job_id}":{"get":{"operationId":"job_status","summary":"job_status"}},"/api/skby/unitops/jobs/{job_id}/result":{"get":{"operationId":"job_result","summary":"job_result"}},"/api/skby/unitops/audit":{"get":{"operationId":"audit_list","summary":"audit_list"}},"/api/skby/unitops/audit/units/{unitcd}":{"get":{"operationId":"audit_unit","summary":"audit_unit"}}}}	e1b5c97b259a2b76423adab8e0e2003b5b9993fe401903fc05f44739501bcb96	\N	\N	skby2-api-import	2026-12-23T12:07:45.550Z	\N	\N	\N	\N
art_c2f3d78e8ef441128a2d7e230511e126	prj_1a36171822df45cd845e51349a3802e1	api_contract	计算失败检查（unit_check.py）	1	draft	{"openapi":"3.0.0","info":{"title":"计算失败检查 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/unit_check.py"},"tags":[{"name":"计算失败检查"}],"paths":{"/api/skby/unit-check/{unitcd}/scenarios":{"get":{"operationId":"list_unit_scenarios","summary":"list_unit_scenarios"}},"/api/skby/unit-check/{unitcd}/check":{"post":{"operationId":"check_unit_scenarios","summary":"check_unit_scenarios"}},"/api/skby/unit-check/{unitcd}/log":{"get":{"operationId":"get_scenario_log","summary":"get_scenario_log"}}}}	7d06314be0e1c77d900caea2d38d077d7fbda12fbd3183aeafb147e1f70b3fdb	\N	\N	skby2-api-import	2026-12-23T12:07:45.567Z	\N	\N	\N	\N
art_f38aaaaa9d0a4b88ba316f4efba0cb16	prj_1a36171822df45cd845e51349a3802e1	api_contract	WATA（wata.py）	1	draft	{"openapi":"3.0.0","info":{"title":"WATA 接口","version":"1.0.0","description":"来源：skby2/server-py/routers/wata.py"},"tags":[{"name":"WATA"}],"paths":{"/api/skby/wata/search":{"get":{"operationId":"search_wata","summary":"search_wata"}},"/api/skby/wata/bbox":{"get":{"operationId":"get_wata_bbox","summary":"get_wata_bbox"}},"/api/skby/wata/by-wscds":{"get":{"operationId":"get_wata_batch","summary":"get_wata_batch"}},"/api/skby/wata-l3":{"get":{"operationId":"get_basin_l3","summary":"get_basin_l3"}},"/api/skby/wata-l4":{"get":{"operationId":"get_basin_l4","summary":"get_basin_l4"}},"/api/skby/wata/{wscd}":{"get":{"operationId":"get_wata","summary":"get_wata"}},"/api/skby/wata/{wscd}/bound-stations":{"get":{"operationId":"get_bound_stations","summary":"get_bound_stations"}}}}	01d8af24b4354c37757e31fda3a162683eac92e6d112c07677793e3c21a629f9	\N	\N	skby2-api-import	2026-12-23T12:07:45.583Z	\N	\N	\N	\N
\.


--
-- Data for Name: assessments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.assessments (assessment_id, requirement_id, assessed_level, related_item_ids, impact_summary, uncertainties, proposed_action, assessor_type, assessor_id, kind_confirmed, impact_modules, options, risks, confidence, needs_people, created_at, source_refs) FROM stdin;
asm_4916258fbb1e417d83ba0ddc865dd513	req_9ef67e6ca2594673b370aec02df492e6	L1	["item_2375a4ffab464548be13f17b463ded15"]	页面与接口前缀会影响所有客户端和深链刷新。	["旧调用方是否仍依赖根路径"]	relevel	human	演示架构师	\N	[]	[]	[]	\N	[]	2026-11-19T07:03:34.850Z	[]
asm_747d56cd393a4d23bc8a48e00de9afe0	req_fdc99e657999480189e955fddb31f354	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:14.459Z	[]
asm_7d57a724a51b45ee9ea56ce098c84d94	req_146700d9ab7a4627ace3389374a67ed0	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:24.579Z	[]
asm_8fbd0667e8d941c891bd24fad9caa798	req_5d2b9f4b0e7b4df9a4258fa1012151ed	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:25.000Z	[]
asm_7c4ee625ca2e4727bd382b5312a56ecb	req_094f96a44f15409f9a2f94cba95b354f	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:25.162Z	[]
asm_0ac030ffd81e49abaf80379dc707054d	req_98fb052746294fc4834c7495d9c0c478	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:25.299Z	[]
asm_4af698b271e54142a781c1867d73ba77	req_463bf1f66a404c71a57936c0a024e692	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:25.440Z	[]
asm_2d462d2745f5434db0527b3084bd769a	req_8d6536a331c449ccb02c9377ab3c960f	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:25.693Z	[]
asm_4ee56245a07744bd8e3e8d6ea1406155	req_0bbbe254343e4acba7b1417d1866c758	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:26.001Z	[]
asm_22270eafab5e432e8fe7c57ceb222e5a	req_3cd121c967c9488699c435085d963371	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:26.126Z	[]
asm_5589143a86b54ad28d3250983e74ec3c	req_05c92755900148908c5eeb663a070a6a	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:26.263Z	[]
asm_ae741158afe541b08750dad8b9031f94	req_f9b1ec3ca4804878ab2c34d4d0caccf7	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:26.431Z	[]
asm_1da52e7cf20d4e2b861e935a2f2cec99	req_ec3399cf2da24f77bd0edb84e9dcd9de	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:26.725Z	[]
asm_fbc3f6d298294d2ba649ec7cca967ebd	req_ff9dae14373b4df0920fddb96795b4d4	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:26.961Z	[]
asm_4dc57257e9394d33bd3a86c3ff5842fd	req_236e36921c0541efb248c9f8ba3aefae	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:27.086Z	[]
asm_4314be7a640b40f499ed57e908413674	req_ac51539b97874ab0aff035d87679a447	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:27.206Z	[]
asm_c54b77277c544a718ffa88abe3476ddc	req_d960035acb794a4899de1e636255648c	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:27.339Z	[]
asm_1784d06fa1e3497ba68f3a2d5695d017	req_e79ae3b43926458c9da8a8d8421a82c1	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:27.481Z	[]
asm_bce84ac0f554495e954a14c44a00b80d	req_5cd620b818d24838ac3b3550db5180ed	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:27.755Z	[]
asm_805aac698082488193db4dc2a58e564c	req_04f5161c242f452a94683b1cf8275df6	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:27.982Z	[]
asm_5fd364ad33264576b293aa086556991c	req_92e07962445a49b698cf64b12196e824	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:28.108Z	[]
asm_f4a980ef5bbe488ab4088126f5bc8ff0	req_0d4ca59c71454f01afe8928b11150a07	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:28.241Z	[]
asm_27a80a2b0d484242bdb21d44d0f315c4	req_0cc2148b2c1447d59c8a854bec2c6ac7	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:28.371Z	[]
asm_64760a7a2d46472a9ad7fdd5661f47dd	req_104fc2e1e9b84c12a1d65014578ef8ab	L2	[]	项目自身演进	[]	accept	human	act_self_owner	\N	[]	[{"name":"实施","tradeoff":"需要改动","recommended":true}]	[]	high	[]	2026-12-22T10:34:28.543Z	[]
\.


--
-- Data for Name: claims; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.claims (claim_id, task_id, worker_id, actor_id, role, claimed_at, heartbeat_at, lease_expires_at, fencing_token, attempt_no, released_at, released_reason, status, created_at) FROM stdin;
clm_21e8d0e12a4349a9a219c44556c4e713	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	演示开发者A	演示开发者A	owner	2026-11-19T07:03:34.987Z	2026-11-19T07:03:34.987Z	2026-11-19T07:33:34.988Z	1	1	2026-11-19T07:03:35.024Z	\N	released	2026-11-19T07:03:34.987Z
clm_fbda24376e754f02ad1719aca2725ed7	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	演示开发者B	演示开发者B	owner	2026-11-19T07:03:35.051Z	2026-11-19T07:03:35.051Z	2026-11-19T07:33:35.051Z	2	2	2026-11-19T09:05:45.275Z	lease_expired	expired	2026-11-19T07:03:35.051Z
clm_b0796d7e568a4b449c31848879ea89f8	task_fb908fa93cd54e9a8b61401bd9c6ed58	验收人	验收人	owner	2026-12-01T08:26:02.134Z	2026-12-01T08:26:02.134Z	2026-12-01T08:56:02.134Z	1	1	2026-12-22T10:26:45.692Z	lease_expired	expired	2026-12-01T08:26:02.134Z
clm_262c1377efb440e8971d416ae916d151	task_673959f7e87c4a909b7284dccc9e4d29	验收人	验收人	owner	2026-12-01T09:00:29.279Z	2026-12-01T09:00:29.279Z	2026-12-01T09:30:29.280Z	1	1	2026-12-22T10:26:45.813Z	lease_expired	expired	2026-12-01T09:00:29.279Z
clm_ef2ab6220d6246848416242b5a75014f	task_dd4b1cd23a6e4f7f91d28663b8559996	act_self_dev	act_self_dev	owner	2026-12-22T10:34:14.618Z	2026-12-22T10:34:14.618Z	2026-12-22T11:34:14.618Z	1	1	2026-12-23T01:31:59.348Z	lease_expired	expired	2026-12-22T10:34:14.618Z
clm_d56869257d824caa8eda5d120b8f6e6d	task_0195fa9782134060aeadf6cdbdeb0797	act_self_dev	act_self_dev	owner	2026-12-22T10:34:24.867Z	2026-12-22T10:34:24.867Z	2026-12-22T11:34:24.868Z	1	1	2026-12-23T01:31:59.351Z	lease_expired	expired	2026-12-22T10:34:24.867Z
clm_abf5841df9b94da29798bd8e3f78ed5c	task_ad7c4ac53cd54d8a9a3f1f83e153306a	act_self_dev	act_self_dev	owner	2026-12-22T10:34:25.115Z	2026-12-22T10:34:25.115Z	2026-12-22T11:34:25.115Z	1	1	2026-12-23T01:31:59.352Z	lease_expired	expired	2026-12-22T10:34:25.115Z
clm_8aa566fc44264e8d8a642c7a82299ab7	task_c181e44a9d36428580e7a95a1c177d56	act_self_dev	act_self_dev	owner	2026-12-22T10:34:25.242Z	2026-12-22T10:34:25.242Z	2026-12-22T11:34:25.242Z	1	1	2026-12-23T01:31:59.352Z	lease_expired	expired	2026-12-22T10:34:25.242Z
clm_102cc14a56ae4608a3660b3d807815c0	task_50e2eec720374bb49a1949aa79766a61	act_self_dev	act_self_dev	owner	2026-12-22T10:34:25.390Z	2026-12-22T10:34:25.390Z	2026-12-22T11:34:25.390Z	1	1	2026-12-23T01:31:59.353Z	lease_expired	expired	2026-12-22T10:34:25.390Z
clm_0fa7047d886049089c4cff7d2da7c0df	task_247ec58cb0244a80b4c61a94012d69bb	act_self_dev	act_self_dev	owner	2026-12-22T10:34:25.574Z	2026-12-22T10:34:25.574Z	2026-12-22T11:34:25.574Z	1	1	2026-12-23T01:31:59.353Z	lease_expired	expired	2026-12-22T10:34:25.574Z
clm_e43f1ee19ccc4f5ab79f4ab1f4e9778c	task_c262dcbb69ec4f24a29dab6703b100e7	act_self_dev	act_self_dev	owner	2026-12-22T10:34:25.885Z	2026-12-22T10:34:25.885Z	2026-12-22T11:34:25.885Z	1	1	2026-12-23T01:31:59.353Z	lease_expired	expired	2026-12-22T10:34:25.885Z
clm_4ef609ada924476e9cf45d42855e6db5	task_e273d2db2ed5426a867393710c930e8d	act_self_dev	act_self_dev	owner	2026-12-22T10:34:26.075Z	2026-12-22T10:34:26.075Z	2026-12-22T11:34:26.076Z	1	1	2026-12-23T01:31:59.354Z	lease_expired	expired	2026-12-22T10:34:26.075Z
clm_1880e5748f4a4826868566074b35e7e7	task_5131dc1fa7114f358920dc0c88aaf2eb	act_self_dev	act_self_dev	owner	2026-12-22T10:34:26.206Z	2026-12-22T10:34:26.206Z	2026-12-22T11:34:26.206Z	1	1	2026-12-23T01:31:59.354Z	lease_expired	expired	2026-12-22T10:34:26.206Z
clm_8b80075199084e8d9bb8ac3848dffa16	task_f9b6f46659ef40d3977cb0a0f3682a9b	act_self_dev	act_self_dev	owner	2026-12-22T10:34:26.350Z	2026-12-22T10:34:26.350Z	2026-12-22T11:34:26.351Z	1	1	2026-12-23T01:31:59.354Z	lease_expired	expired	2026-12-22T10:34:26.350Z
clm_497073ceec074f3e86076e4d75fb8c79	task_f22b543d65594d0c97705ec24eecfc3a	act_self_dev	act_self_dev	owner	2026-12-22T10:34:26.588Z	2026-12-22T10:34:26.588Z	2026-12-22T11:34:26.588Z	1	1	2026-12-23T01:31:59.355Z	lease_expired	expired	2026-12-22T10:34:26.588Z
clm_3975e9048c6c49fbbe628397c9667204	task_e2ffb71e9f7b41e9902b7b5326be41a5	act_self_dev	act_self_dev	owner	2026-12-22T10:34:26.875Z	2026-12-22T10:34:26.875Z	2026-12-22T11:34:26.875Z	1	1	2026-12-23T01:31:59.355Z	lease_expired	expired	2026-12-22T10:34:26.875Z
clm_20ceef6a80b1481cb1e41493a3b7965b	task_0a5e97bffc6f45c5bdc0f929bc201857	act_self_dev	act_self_dev	owner	2026-12-22T10:34:27.034Z	2026-12-22T10:34:27.034Z	2026-12-22T11:34:27.034Z	1	1	2026-12-23T01:31:59.355Z	lease_expired	expired	2026-12-22T10:34:27.034Z
clm_6d9352e9f4f0454ebb91fc08fb3926a1	task_5eaaf2e36338437ba5fb75d2d27ca83b	act_self_dev	act_self_dev	owner	2026-12-22T10:34:27.156Z	2026-12-22T10:34:27.156Z	2026-12-22T11:34:27.156Z	1	1	2026-12-23T01:31:59.356Z	lease_expired	expired	2026-12-22T10:34:27.156Z
clm_4eb7bb7f1b194164942a9ccb5c820926	task_4443885233ae4c6abe21e20faf2597c8	act_self_dev	act_self_dev	owner	2026-12-22T10:34:27.282Z	2026-12-22T10:34:27.282Z	2026-12-22T11:34:27.282Z	1	1	2026-12-23T01:31:59.356Z	lease_expired	expired	2026-12-22T10:34:27.282Z
clm_a8934f0309da415381f13da4179ad1db	task_08fbd33d35724c98838d8363215b2196	act_self_dev	act_self_dev	owner	2026-12-22T10:34:27.419Z	2026-12-22T10:34:27.419Z	2026-12-22T11:34:27.419Z	1	1	2026-12-23T01:31:59.356Z	lease_expired	expired	2026-12-22T10:34:27.419Z
clm_4e24c41c15d641efa4caf531933daff7	task_c12193c60d9448efa1e93a1aa3f4580e	act_self_dev	act_self_dev	owner	2026-12-22T10:34:27.642Z	2026-12-22T10:34:27.642Z	2026-12-22T11:34:27.642Z	1	1	2026-12-23T01:31:59.356Z	lease_expired	expired	2026-12-22T10:34:27.642Z
clm_74ffa939d723400281c8547932ce3a1f	task_7af645c766644f42a1f916ad2e52fb8d	act_self_dev	act_self_dev	owner	2026-12-22T10:34:27.913Z	2026-12-22T10:34:27.913Z	2026-12-22T11:34:27.914Z	1	1	2026-12-23T01:31:59.357Z	lease_expired	expired	2026-12-22T10:34:27.913Z
clm_b5475ff8d82a4dc1a6046b64fe17e9e5	task_ff2b7b44daf94000b86d7c7b69654f07	act_self_dev	act_self_dev	owner	2026-12-22T10:34:28.057Z	2026-12-22T10:34:28.057Z	2026-12-22T11:34:28.058Z	1	1	2026-12-23T01:31:59.357Z	lease_expired	expired	2026-12-22T10:34:28.057Z
clm_2c72b46921a94c42b8d71f6a40eaeacc	task_f0b4d3ad1cea468ea5adab8d59b61b26	act_self_dev	act_self_dev	owner	2026-12-22T10:34:28.189Z	2026-12-22T10:34:28.189Z	2026-12-22T11:34:28.189Z	1	1	2026-12-23T01:31:59.357Z	lease_expired	expired	2026-12-22T10:34:28.189Z
clm_2895fe33afb24ababf531ecac52fff9f	task_1bc2557a687b4ef48a740c62084b2af0	act_self_dev	act_self_dev	owner	2026-12-22T10:34:28.321Z	2026-12-22T10:34:28.321Z	2026-12-22T11:34:28.321Z	1	1	2026-12-23T01:31:59.358Z	lease_expired	expired	2026-12-22T10:34:28.321Z
clm_cceadf40978f48afa010f532f5862613	task_3e4a089f6075450fb23f1c51adf3a4b5	act_self_dev	act_self_dev	owner	2026-12-22T10:34:28.445Z	2026-12-22T10:34:28.445Z	2026-12-22T11:34:28.446Z	1	1	2026-12-23T01:31:59.358Z	lease_expired	expired	2026-12-22T10:34:28.445Z
clm_0288c1fffc7e4b049d0381eaa6123e01	task_387fcd1ffd1f4848ba4f40b84e852377	act_self_dev	act_self_dev	owner	2026-12-22T10:34:28.727Z	2026-12-22T10:34:28.727Z	2026-12-22T11:34:28.728Z	1	1	2026-12-23T01:31:59.358Z	lease_expired	expired	2026-12-22T10:34:28.727Z
\.


--
-- Data for Name: command_ledger; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.command_ledger (command_id, actor_id, method, path, payload_digest, status_code, response_body, content_type, response_headers, replay_count, created_at) FROM stdin;
df54c444-13af-4b96-84de-f790f8748779	legacy	POST	/submissions/sub_1/review	c60fe771936f5645e30540298348045fe58b688946f062d7a013aae7ada6c0f9	404	{"ok":false,"error":"提交不存在：sub_1"}	application/json; charset=utf-8	{}	0	2026-12-01T08:12:57.436Z
499f4ae9-f337-41f1-b419-181f412104a4	legacy	POST	/submissions/sub_1/review	df8c185a482a5a53f69ef35692cf35f64b4959778890665e361070c445675f1c	404	{"ok":false,"error":"提交不存在：sub_1"}	application/json; charset=utf-8	{}	0	2026-12-01T08:12:57.513Z
cd6ec1aa-98af-45fb-9ec9-d0855d0766fd	legacy	POST	/submissions/sub_1/review	c60fe771936f5645e30540298348045fe58b688946f062d7a013aae7ada6c0f9	404	{"ok":false,"error":"提交不存在：sub_1"}	application/json; charset=utf-8	{}	0	2026-12-01T08:13:04.477Z
db1cadcf-ef72-4925-9470-5040e01226f6	legacy	POST	/submissions/sub_1/review	df8c185a482a5a53f69ef35692cf35f64b4959778890665e361070c445675f1c	404	{"ok":false,"error":"提交不存在：sub_1"}	application/json; charset=utf-8	{}	0	2026-12-01T08:13:04.530Z
7b4e1953-4aaf-41b3-942e-344debaf91a3	legacy	POST	/requirements/req_1/plan	de9e1e27ba8979954ee7ad15c02b46c88a3cf2c514f186baf87d60e66c807372	404	{"ok":false,"error":"需求不存在：req_1"}	application/json; charset=utf-8	{}	0	2026-12-01T11:16:39.963Z
1a43f6f5-8ee0-433d-a2ca-4fe5260df21a	legacy	POST	/requirements/req_1/plan	de9e1e27ba8979954ee7ad15c02b46c88a3cf2c514f186baf87d60e66c807372	404	{"ok":false,"error":"需求不存在：req_1"}	application/json; charset=utf-8	{}	0	2026-12-01T11:16:47.061Z
\.


--
-- Data for Name: convention_packs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.convention_packs (pack_id, name, description, status, version, scope, project_id, rules, created_by, created_at, activated_at, supersedes, imported_from, activated_actor_type) FROM stdin;
pack_c037ba78f1a848eebc85f344bb5d3b9a	演示：API 约定	团队偏好示例。	active	1	project	prj_cbc7f98fa1aa4512940854c7c8056e9a	[{"key":"api.methods.forbidden","category":"api","title":"禁止 PUT/DELETE","severity":"must","value":{"methods":["put","delete"]},"rationale":"网关只支持查询/动作式 POST。","examples":[]},{"key":"api.response","category":"api","title":"统一响应包络","severity":"must","value":{"fields":["status","message","data"]},"rationale":"前端统一按包络解析。","examples":[]},{"key":"api.path.case","category":"api","title":"路径 kebab-case","severity":"must","value":{"style":"kebab-case"},"rationale":"","examples":[]},{"key":"api.field.case","category":"api","title":"字段 camelCase","severity":"should","value":{"style":"camelCase"},"rationale":"","examples":[]}]	演示	2026-11-19T09:09:46.946Z	2026-11-19T09:09:46.977Z	\N	\N	legacy
pack_755df537b95e410abe72061892eb9cab	实时雨水情数据库接入约定（SL323-2011）	任何项目接雨水情库都按 SL323-2011 的表结构；接入先做差异比对，省份自选动作要记录	draft	1	team	\N	[{"key":"rainwater-standard","category":"other","title":"雨水情库表结构一律以 SL323-2011 为准（77 张表 / 6 大类 B R F S E D）","severity":"must","value":null,"rationale":"","examples":[]},{"key":"rainwater-stcd","category":"other","title":"全库入口是 STCD（8 位测站编码），任何表都通过它关联 ST_STBPRP_B","severity":"must","value":null,"rationale":"","examples":[]},{"key":"rainwater-tm","category":"other","title":"实时信息表复合主键 = (TM, STCD)，时间在前三站在后，按时间建索引","severity":"must","value":null,"rationale":"","examples":[]},{"key":"rainwater-diff","category":"other","title":"接入先比对实际库与标准的差异（缺表/改名/字段类型/编码位数/省份加表），差异写进项目领域知识","severity":"must","value":null,"rationale":"","examples":[]},{"key":"rainwater-fields","category":"other","title":"要素字段用标准标识：降水 DRP/DYP、河道 Z/Q、水库 RZ/INQ/OQ/W、闸 ELZ/SLZ/OQ、潮位 TL","severity":"should","value":null,"rationale":"","examples":[]},{"key":"rainwater-sttp","category":"other","title":"站类 STTP 决定关联哪张实时表（PP 雨量 / ZQ 河道水文 / ZZ 河道水位 / RR 水库）","severity":"should","value":null,"rationale":"","examples":[]},{"key":"rainwater-importance","category":"other","title":"查询优先用 C 级（主外键）与 I 级（要素值）字段，S 级（时间戳/备注/拼音码/扩展键）可忽略","severity":"should","value":null,"rationale":"","examples":[]}]	rainwater-db-import	2026-12-24T03:08:26.299Z	\N	\N	\N	\N
\.


--
-- Data for Name: decisions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.decisions (decision_id, requirement_id, conclusion, final_level, reason, confirmed_by, confirmed_at, policy_ref, assessment_ref, created_at, confirmed_actor_type) FROM stdin;
dec_e7d567ceb063420b93d9fe726b8153e6	req_9ef67e6ca2594673b370aec02df492e6	relevelled	L1	统一 URL 属于公共接口约定，影响全部调用方。	演示负责人	2026-11-19T07:03:34.900Z	\N	\N	2026-11-19T07:03:34.900Z	legacy
dec_599b103a57c344b1abd8e1ecdd99a310	req_7e7aa6cec48f47349aee9ed0764fb23e	accepted	L1	x	验收	2026-12-01T11:31:23.805Z	\N	\N	2026-12-01T11:31:23.805Z	legacy
dec_0ff97add70704e788381c20833f74662	req_c2026f9485b24d50a85cc50f3b65d098	rejected	\N	1	admin	2026-12-23T11:57:55.208Z	\N	\N	2026-12-23T11:57:55.208Z	human
dec_d969a2fdf57c4e71adbd610e4db14374	req_452ff783b25043a5b5fca7551613a2a1	rejected	\N	1	admin	2026-12-23T11:57:57.843Z	\N	\N	2026-12-23T11:57:57.843Z	human
dec_ce6a090166354335ad2545ba96e9d0dc	req_fb74004973e944c08f0fce00205db70f	rejected	\N	1	admin	2026-12-23T11:58:00.095Z	\N	\N	2026-12-23T11:58:00.095Z	human
\.


--
-- Data for Name: definition_events; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.definition_events (event_id, project_id, object_type, object_id, event_type, actor, reason, refs, occurred_at, created_at) FROM stdin;
evt_d42f054a4ae54a09ab6c3773644ebe5d	prj_cbc7f98fa1aa4512940854c7c8056e9a	convention_pack	pack_c037ba78f1a848eebc85f344bb5d3b9a	convention_pack.created	演示	创建约定包：演示：API 约定	[]	2026-11-19T09:09:46.946Z	2026-11-19T09:09:46.946Z
evt_76fb38903e7e47789988333f19ced76f	prj_cbc7f98fa1aa4512940854c7c8056e9a	convention_pack	pack_c037ba78f1a848eebc85f344bb5d3b9a	convention_pack.activated	演示	演示启用	[]	2026-11-19T09:09:46.977Z	2026-11-19T09:09:46.977Z
evt_f4c51cec478b4abe981d7638caff19e3	prj_cbc7f98fa1aa4512940854c7c8056e9a	workflow_template	wft_53dc978543664c1c856528fc379b9d62	workflow_template.created	演示	创建编排模板：contract-first-api	[]	2026-11-19T09:09:46.998Z	2026-11-19T09:09:46.998Z
evt_7a1dc3f3e7ec43578e813523139531b3	prj_cbc7f98fa1aa4512940854c7c8056e9a	workflow_template	wft_53dc978543664c1c856528fc379b9d62	workflow_template.activated	演示	启用内置 contract-first-api 编排模板	[]	2026-11-19T09:09:47.023Z	2026-11-19T09:09:47.023Z
evt_cb04ca073eea4ab3bdcb2a17187e4c1b	\N	actor	act_3e4feb9f11b240eaae0ee2b01acd3f8a	actor.created	演示	创建主体：演示负责人	["admin"]	2026-11-19T09:09:47.135Z	2026-11-19T09:09:47.135Z
evt_2b149f5b31154f8ea9b0b91ea902b799	\N	actor	act_372ef5d6a485426eb251d1e48fd204a6	actor.created	演示	创建主体：演示评审者	[]	2026-11-19T09:09:47.153Z	2026-11-19T09:09:47.153Z
evt_86ff5381138d40d9aa1593600d168110	\N	actor	act_3648570c016c4e50a5eb33833fc08dd3	actor.created	演示	创建 Agent：演示 Agent	["act_3e4feb9f11b240eaae0ee2b01acd3f8a"]	2026-11-19T09:09:47.173Z	2026-11-19T09:09:47.173Z
evt_8eda5db137a1425b9bebf9c3559ceeb2	\N	delegation	dlg_63e2db74e2324db0bde8de0a81444c1f	delegation.created	演示	委派 act_3648570c016c4e50a5eb33833fc08dd3 代表 act_3e4feb9f11b240eaae0ee2b01acd3f8a	["act_3648570c016c4e50a5eb33833fc08dd3","act_3e4feb9f11b240eaae0ee2b01acd3f8a","prj_cbc7f98fa1aa4512940854c7c8056e9a"]	2026-11-19T09:09:47.175Z	2026-11-19T09:09:47.175Z
evt_3fedb34f0de64e03bff3f90e51e47b2b	\N	actor	act_self_owner	actor.created	act_self_owner	创建主体：项目负责人	[]	2026-12-22T10:31:30.730Z	2026-12-22T10:31:30.730Z
evt_8bfdcd9691c444d2b2abc0091e1ee001	\N	actor	act_self_dev	actor.created	act_self_dev	创建主体：开发主力	[]	2026-12-22T10:31:31.002Z	2026-12-22T10:31:31.002Z
evt_bd0081ccb00f434eb95e0a2c763e62f7	\N	actor	act_self_reviewer	actor.created	act_self_reviewer	创建主体：评审人	[]	2026-12-22T10:31:31.061Z	2026-12-22T10:31:31.061Z
evt_d3d49ae732664fd39350e1bd7607ff18	\N	actor	act_self_ai	actor.created	act_self_owner	创建 Agent：AI 助手	["act_self_owner"]	2026-12-22T10:31:51.771Z	2026-12-22T10:31:51.771Z
evt_d97d06637fbd4518b1bbda618fdf3d45	\N	delegation	dlg_54639de9eee94d2aba461b82f4584a0b	delegation.created	act_self_owner	委派 act_self_ai 代表 act_self_owner	["act_self_ai","act_self_owner"]	2026-12-22T10:31:51.936Z	2026-12-22T10:31:51.936Z
evt_e45460f550754a81ae3246c379ec9ebf	\N	actor	act_3f97270547c6444693cfab5e6d566a37	actor.created	bootstrap	引导管理员账号：admin	[]	2026-12-23T02:57:40.042Z	2026-12-23T02:57:40.042Z
evt_f6b7f0597e5e45d9ae81089695195d44	\N	credential	sap_f11f7e3cf01e42418ddb6526d4a31983	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T02:58:00.696Z	2026-12-23T02:58:00.696Z
evt_7a483ad373ed49e08a8a844cb555b3b3	\N	credential	sap_707c23d20bdb4d64a6714dcadfaccadd	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T03:08:20.884Z	2026-12-23T03:08:20.884Z
evt_4eb2e302249b4568b49b9f5d4d8c4b8b	\N	actor	act_dfb5615e3dd1422ea1fe7499d7eb04f5	actor.created	act_dfb5615e3dd1422ea1fe7499d7eb04f5	创建主体：验证外来者-1797995300904	[]	2026-12-23T03:08:20.913Z	2026-12-23T03:08:20.913Z
evt_ab33346996ef4185971bdf8076b96032	\N	credential	cred_ca84e2e24daa47669cbe59ef3b95c34d	credential.issued	act_dfb5615e3dd1422ea1fe7499d7eb04f5	为 验证外来者-1797995300904 签发凭据	["act_dfb5615e3dd1422ea1fe7499d7eb04f5"]	2026-12-23T03:08:20.937Z	2026-12-23T03:08:20.937Z
evt_fffb71874cac47228bd2ab321decd026	\N	credential	sap_5731262868d24a728bad66b26ae24c56	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T03:08:51.068Z	2026-12-23T03:08:51.068Z
evt_d3e54bf3f29e49c79cc2ff06f6b7829f	\N	actor	act_91fe81ccd31a4329b1b136d1ab39c611	actor.created	act_91fe81ccd31a4329b1b136d1ab39c611	创建主体：验证外来者-1797995331092	[]	2026-12-23T03:08:51.101Z	2026-12-23T03:08:51.101Z
evt_5c9ecba74e8a47a7adad61b7a947b5f5	\N	credential	cred_754553b16a8c4236a3e04f8d209a821e	credential.issued	act_91fe81ccd31a4329b1b136d1ab39c611	为 验证外来者-1797995331092 签发凭据	["act_91fe81ccd31a4329b1b136d1ab39c611"]	2026-12-23T03:08:51.124Z	2026-12-23T03:08:51.124Z
evt_1bbc0e5b205a439ebc0d472ea97b3dc7	\N	credential	sap_718c0d5514c544e09d4d74f0e443d895	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T04:10:06.775Z	2026-12-23T04:10:06.775Z
evt_bf6aa140ab3049d9891e5baafc111413	\N	credential	sap_d154fecd04594195822c825e8c6bd832	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T04:15:09.992Z	2026-12-23T04:15:09.992Z
evt_a78a15d308f64e9d86df71ceb7872d46	\N	credential	sap_68cce1e3d0d74a7c9be7603ad0fa5350	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T04:29:03.273Z	2026-12-23T04:29:03.273Z
evt_5a0d29061f52452d976fe8d4dce91024	\N	credential	sap_2151d5a7e47446d4afddc68ccbe6442a	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T04:34:43.029Z	2026-12-23T04:34:43.029Z
evt_4150f4da857f482b88d11682d947e99c	\N	credential	sap_ee03eb4ad04e4181a00dde97a2eb44ca	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T04:35:24.599Z	2026-12-23T04:35:24.599Z
evt_2c47db85c27e4f928cc5e522309e0221	\N	credential	sap_706ae6e4287b4394a2eb3a8ef26e0d55	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T04:37:09.586Z	2026-12-23T04:37:09.586Z
evt_cc7241b2ef884b0f8553611dc55ed746	\N	credential	sap_d33fea58f45e4f52985c28bad7b16d4b	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T04:53:38.934Z	2026-12-23T04:53:38.934Z
evt_c8e81c8f8fc84f11a9d8be7891b96a4b	\N	credential	sap_69eeee9c155c4f2292235cbf717cd40e	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T04:53:58.916Z	2026-12-23T04:53:58.916Z
evt_a4fe2a6fb7a3409693365c92c64da9e2	\N	credential	sap_ac5a1bfbc05e41a08774dca393518ce5	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T05:02:35.727Z	2026-12-23T05:02:35.727Z
evt_895e2fa0c47a4cafb90d49d501bfaa12	\N	credential	sap_beeb4ff6f02a44cea2bcb011f485920f	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T05:03:13.199Z	2026-12-23T05:03:13.199Z
evt_42f28cf8f34640c6b2d1663be5d2f28f	\N	credential	sap_e344b9c9b9ec492d855f4ae415d82c8d	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T05:31:06.420Z	2026-12-23T05:31:06.420Z
evt_6a9ea971920c4de2ad39fb7508363e8e	\N	credential	sap_86b7628151ea40cd95fc31bd1a3a768b	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T05:32:08.076Z	2026-12-23T05:32:08.076Z
evt_8389d504a01748c98489d3aa02cdde35	\N	credential	sap_69807e2cbe964677aae7010a70bd03ad	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T05:37:48.605Z	2026-12-23T05:37:48.605Z
evt_ec676648f2eb4a2d9b97ca9c35e52952	\N	credential	sap_3a3bd72158a349c69e12a5fe33118103	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T05:38:02.822Z	2026-12-23T05:38:02.822Z
evt_3c7abb6160004fc6b577c1f072a8b0be	\N	credential	sap_8082b491c9bd485bb95c712a78d3fd6f	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T05:47:18.428Z	2026-12-23T05:47:18.428Z
evt_5c3abc55501041a69a81479bb33f50e5	\N	credential	sap_cf760ee6d1af48e3b187c9600d0518ff	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T05:49:37.470Z	2026-12-23T05:49:37.470Z
evt_07fab82c199f43c2958b97c8883a3c81	\N	credential	sap_54906c610f1c45618912cf02db8e2b8a	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:02:06.463Z	2026-12-23T06:02:06.463Z
evt_62ae5336e3644bcb9dad8138f3755356	\N	credential	sap_0f91e42093d344849093cc2b3a63c3b3	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:02:55.581Z	2026-12-23T06:02:55.581Z
evt_20a4bdb397d5480ba85427b0fec69769	\N	credential	sap_5b7cc41cb6374779b088e3c3123fcf49	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:16:33.676Z	2026-12-23T06:16:33.676Z
evt_4b605defc1de4bf78e326a5feebf07b0	\N	credential	sap_adcb619e4c6f479eb3650e582c75c1e2	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:19:18.895Z	2026-12-23T06:19:18.895Z
evt_2513ed1aef8e43d1a48af06ffcf3975f	\N	credential	sap_f50e2291678c4f518cf76b0cc314cb2a	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:23:53.463Z	2026-12-23T06:23:53.463Z
evt_67d358ca5bb745a6995c76880531c6c3	\N	credential	sap_710551897e45407e8ece39bee7d65fbf	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:28:17.753Z	2026-12-23T06:28:17.753Z
evt_86e49edf5c6d4c5095a21c300ba702be	\N	actor	act_841947fa40ed46809e04cbfd4763bf8c	actor.created	act_841947fa40ed46809e04cbfd4763bf8c	创建主体：douliyang	[]	2026-12-23T06:49:19.049Z	2026-12-23T06:49:19.049Z
evt_6d8fd772ae07424fbb48c404dfb97662	\N	credential	sap_4df8a519275644d0ba0d1237a51dfb26	credential.issued	act_841947fa40ed46809e04cbfd4763bf8c	为 douliyang 签发凭据	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T06:49:19.092Z	2026-12-23T06:49:19.092Z
evt_9b202e9f06234b1c8fc2212177fbe00d	\N	credential	sap_a2a4600c44654f3fa90a94db42f8804d	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:55:01.450Z	2026-12-23T06:55:01.450Z
evt_ba5533031f004b8c9bffb46b9f550248	\N	credential	sap_98b4b26cce9f4bf7929af4f4b5b5741f	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:58:23.738Z	2026-12-23T06:58:23.738Z
evt_2a21ccabe78244f184a11f889612a6fd	\N	credential	sap_3944ff63b60840ccab2fdba1ad653c8d	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:58:38.568Z	2026-12-23T06:58:38.568Z
evt_62ffa34da09a4baba5248e2c1498eac5	\N	credential	sap_89673d81ddd444ae876c187615020b61	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:58:47.892Z	2026-12-23T06:58:47.892Z
evt_888528d229994666b1db6e618cec77ba	\N	actor	act_e7ba4baf9b5f484c92ae64b3f294938f	actor.created	act_e7ba4baf9b5f484c92ae64b3f294938f	创建主体：???	[]	2026-12-23T06:58:48.033Z	2026-12-23T06:58:48.033Z
evt_d0298b99ac2b4a7a8a84e028701e02f2	\N	actor	act_599e718286f04a5e8ba99a98f7e451a4	actor.created	act_599e718286f04a5e8ba99a98f7e451a4	创建主体：???	[]	2026-12-23T06:58:48.119Z	2026-12-23T06:58:48.119Z
evt_4035b92cd8c44765b61d091ae264de85	\N	actor	act_101a8394cfdf434a9d60b0f1592ff834	actor.created	act_101a8394cfdf434a9d60b0f1592ff834	创建主体：??	[]	2026-12-23T06:58:48.201Z	2026-12-23T06:58:48.201Z
evt_ca4e71b6bf204d8db883b38e71775a7a	\N	actor	act_b5ccf6cb5acf4a2db42e67429b052177	actor.created	act_b5ccf6cb5acf4a2db42e67429b052177	创建主体：??	[]	2026-12-23T06:58:48.272Z	2026-12-23T06:58:48.272Z
evt_d92081fb502847b38fcd8afd02c962de	\N	actor	act_fc8368d47d38447a808a3569bedf593b	actor.created	act_fc8368d47d38447a808a3569bedf593b	创建主体：???	[]	2026-12-23T06:58:48.368Z	2026-12-23T06:58:48.368Z
evt_5da72b5bd0444d308296dca9dc098d09	\N	actor	act_29e0baef806147ddb58b5e2225aed5ff	actor.created	act_29e0baef806147ddb58b5e2225aed5ff	创建主体：???	[]	2026-12-23T06:58:48.442Z	2026-12-23T06:58:48.442Z
evt_241b66ecf1bb4912a4c5da0a6db4e2d8	\N	actor	act_a087a4beb12640769a9f14ded2bd5ab0	actor.created	act_a087a4beb12640769a9f14ded2bd5ab0	创建主体：???	[]	2026-12-23T06:58:48.512Z	2026-12-23T06:58:48.512Z
evt_329006c370f84f458190ae5626a97600	\N	actor	act_b60d3e2f12844abcb8a51b6f38b8d569	actor.created	act_b60d3e2f12844abcb8a51b6f38b8d569	创建主体：???	[]	2026-12-23T06:58:48.584Z	2026-12-23T06:58:48.584Z
evt_992e6d950899468aac15c765d01a6f49	\N	actor	act_e49ace4be73e4c5a80281caf82b52fc0	actor.created	act_e49ace4be73e4c5a80281caf82b52fc0	创建主体：??	[]	2026-12-23T06:58:48.645Z	2026-12-23T06:58:48.645Z
evt_87f866549d0f4124aa73fe41ec9e2331	\N	actor	act_819a343fbe894e0b88fe42da84dd54f8	actor.created	act_819a343fbe894e0b88fe42da84dd54f8	创建主体：???	[]	2026-12-23T06:58:48.709Z	2026-12-23T06:58:48.709Z
evt_424fed80955f460c89deff8ac75d1b95	\N	actor	act_1043833c5d924e3ba854f263f030667e	actor.created	act_1043833c5d924e3ba854f263f030667e	创建主体：???	[]	2026-12-23T06:58:48.799Z	2026-12-23T06:58:48.799Z
evt_7ae670ac43e94aaeabf92790b6ea1aba	\N	actor	act_771c407e5de34f1687bf55c73261fbc7	actor.created	act_771c407e5de34f1687bf55c73261fbc7	创建主体：???	[]	2026-12-23T06:58:48.884Z	2026-12-23T06:58:48.884Z
evt_71787b19129c48669b102f82eefe150e	\N	credential	sap_b82f6f90b10c442b8a9cd480b79fd485	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:59:00.905Z	2026-12-23T06:59:00.905Z
evt_f27adacf34f94b38ab3512f34b18eea1	\N	actor	act_91fe81ccd31a4329b1b136d1ab39c611	actor.disabled	system	??????	[]	2026-12-23T06:59:01.033Z	2026-12-23T06:59:01.033Z
evt_9025fca83b4b486eaa3f6dac7cff4121	\N	actor	act_dfb5615e3dd1422ea1fe7499d7eb04f5	actor.disabled	system	??????	[]	2026-12-23T06:59:01.072Z	2026-12-23T06:59:01.072Z
evt_cb079fb75b374a29ab73ec0ca16b543f	\N	actor	act_self_ai	actor.disabled	system	??????	[]	2026-12-23T06:59:01.122Z	2026-12-23T06:59:01.122Z
evt_e4810b33ee274eb8b98f03e16830b3a1	\N	actor	act_self_reviewer	actor.disabled	system	??????	[]	2026-12-23T06:59:01.178Z	2026-12-23T06:59:01.178Z
evt_1cf4e587453e4d09b6e7ff756994668a	\N	actor	act_self_dev	actor.disabled	system	??????	[]	2026-12-23T06:59:01.218Z	2026-12-23T06:59:01.218Z
evt_c88608b828304f839514b64ba56f9a4e	\N	actor	act_self_owner	actor.disabled	system	??????	[]	2026-12-23T06:59:01.254Z	2026-12-23T06:59:01.254Z
evt_39c76433b2ed4f45a50cefec7a611e6a	\N	actor	act_3648570c016c4e50a5eb33833fc08dd3	actor.disabled	system	??????	[]	2026-12-23T06:59:01.288Z	2026-12-23T06:59:01.288Z
evt_6ad502803129463992a3a7308b13a761	\N	actor	act_372ef5d6a485426eb251d1e48fd204a6	actor.disabled	system	??????	[]	2026-12-23T06:59:01.330Z	2026-12-23T06:59:01.330Z
evt_2628fe5d27f94061ba6f790a02f345e6	\N	actor	act_3e4feb9f11b240eaae0ee2b01acd3f8a	actor.disabled	system	??????	[]	2026-12-23T06:59:01.382Z	2026-12-23T06:59:01.382Z
evt_a97dd0f5ed51410b98bff4cc20e6d8c6	\N	credential	sap_7793c853d9704d4c805f5deb821bee05	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T06:59:57.443Z	2026-12-23T06:59:57.443Z
evt_df5ded005fc044db8cd3f4e167ebf2ef	\N	credential	sap_9bcb9dd79f32475a91481cd4ebc6c697	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:01:21.622Z	2026-12-23T07:01:21.622Z
evt_c9db02e0ebd74e319f5a56e026c151ba	\N	credential	sap_98b3e785ba6d41b1bb4ddd652b869b91	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:01:27.997Z	2026-12-23T07:01:27.997Z
evt_19ff296d158a452ebdad367b4eb2d9e8	\N	credential	sap_0593f13c0cf4495d8a81f7fae121f2a2	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:01:41.625Z	2026-12-23T07:01:41.625Z
evt_4b3d1b9fc31a4f0987f0dd3dc89d68b6	\N	credential	sap_9d354afd57d94a4fb13c988ab9d92f53	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:01:59.106Z	2026-12-23T07:01:59.106Z
evt_3398817392e14c54954063434e54ffd9	\N	credential	sap_7ad833f255fa459e8915fa07d37385f5	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:02:16.077Z	2026-12-23T07:02:16.077Z
evt_975e5dce008e42baa1cb7ae59f451d68	\N	credential	sap_d95545e5917341279669cacbf65e8464	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:02:38.756Z	2026-12-23T07:02:38.756Z
evt_2db86042bb6740bcb26a2d096270b504	\N	credential	sap_000368aa5d8046e18a1443154ba145c6	credential.issued	act_771c407e5de34f1687bf55c73261fbc7	为 李家旺 签发凭据	["act_771c407e5de34f1687bf55c73261fbc7"]	2026-12-23T07:06:14.074Z	2026-12-23T07:06:14.074Z
evt_7cd90f05516d47988542de7c3d27e364	\N	credential	sap_69989fb31cbb4bae9e91458685420613	credential.issued	act_1043833c5d924e3ba854f263f030667e	为 赵胜亚 签发凭据	["act_1043833c5d924e3ba854f263f030667e"]	2026-12-23T07:10:54.783Z	2026-12-23T07:10:54.783Z
evt_78a098beaba94d7eb2003000958bed93	\N	credential	sap_ea642f0bf9c34d8c8af70068c6fa08c2	credential.issued	act_819a343fbe894e0b88fe42da84dd54f8	为 朱焓钊 签发凭据	["act_819a343fbe894e0b88fe42da84dd54f8"]	2026-12-23T07:10:54.810Z	2026-12-23T07:10:54.810Z
evt_961a5bb1de424a54b1a1423c26be36c3	\N	credential	sap_6d891eeaef1745648af1ff214d907f22	credential.issued	act_e49ace4be73e4c5a80281caf82b52fc0	为 王岩 签发凭据	["act_e49ace4be73e4c5a80281caf82b52fc0"]	2026-12-23T07:10:54.839Z	2026-12-23T07:10:54.839Z
evt_229fdcb7d9354689a93141c049504bfa	\N	credential	sap_17d427166ebb4138859e2811a3bf6145	credential.issued	act_b60d3e2f12844abcb8a51b6f38b8d569	为 李小昆 签发凭据	["act_b60d3e2f12844abcb8a51b6f38b8d569"]	2026-12-23T07:10:54.871Z	2026-12-23T07:10:54.871Z
evt_c30be603001142218528a0667a6a5cc1	\N	credential	sap_3d8c3c73aca84f01963b0816ec6f9c1b	credential.issued	act_a087a4beb12640769a9f14ded2bd5ab0	为 张顺坤 签发凭据	["act_a087a4beb12640769a9f14ded2bd5ab0"]	2026-12-23T07:10:54.899Z	2026-12-23T07:10:54.899Z
evt_4ed444614dd1431eb90be01d43eb3123	\N	credential	sap_261691983670460c8a34d38566b1b9e4	credential.issued	act_29e0baef806147ddb58b5e2225aed5ff	为 徐甜甜 签发凭据	["act_29e0baef806147ddb58b5e2225aed5ff"]	2026-12-23T07:10:54.927Z	2026-12-23T07:10:54.927Z
evt_a11e28d2688f4045a460901d21bb6519	\N	credential	sap_c96d669c0f81484fb0c8da7331a9604c	credential.issued	act_fc8368d47d38447a808a3569bedf593b	为 刘天一 签发凭据	["act_fc8368d47d38447a808a3569bedf593b"]	2026-12-23T07:10:54.955Z	2026-12-23T07:10:54.955Z
evt_9dbdccca3d5e4ca7a8e24815a5b141d4	\N	credential	sap_7c98ae90f24f4c1b850cba6daeb87c09	credential.issued	act_b5ccf6cb5acf4a2db42e67429b052177	为 刘情 签发凭据	["act_b5ccf6cb5acf4a2db42e67429b052177"]	2026-12-23T07:10:54.979Z	2026-12-23T07:10:54.979Z
evt_b9c9ea461a914211854ec910c3d70c20	\N	credential	sap_56335af37ab043968c89a3acac2e2d22	credential.issued	act_101a8394cfdf434a9d60b0f1592ff834	为 董睿 签发凭据	["act_101a8394cfdf434a9d60b0f1592ff834"]	2026-12-23T07:10:55.010Z	2026-12-23T07:10:55.010Z
evt_d3aad27485ad4a6cabe98db82b36f183	\N	credential	sap_0c171339f829448381e33b9841a0c961	credential.issued	act_599e718286f04a5e8ba99a98f7e451a4	为 胡民超 签发凭据	["act_599e718286f04a5e8ba99a98f7e451a4"]	2026-12-23T07:10:55.054Z	2026-12-23T07:10:55.054Z
evt_ce3c2a1633aa455e8d1b9b6d4e133f4e	\N	credential	sap_b74ce5d36272485eb3c7a97bad4311f8	credential.issued	act_e7ba4baf9b5f484c92ae64b3f294938f	为 任文嘉 签发凭据	["act_e7ba4baf9b5f484c92ae64b3f294938f"]	2026-12-23T07:11:00.884Z	2026-12-23T07:11:00.884Z
evt_55d79a9ed5e64e64b61b88ebe50248e3	\N	credential	sap_80119b8ceb90493e93124eee555ccfc0	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:13:58.608Z	2026-12-23T07:13:58.608Z
evt_2bcbf6e5f10d4fcfbb7065d2414e3e14	\N	credential	sap_eb85039e91ec49c48a1e5911ffc570f0	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:15:58.796Z	2026-12-23T07:15:58.796Z
evt_4ef975c811234e31b2d92333bc99012d	\N	credential	sap_d28a99c4b7e749beab9baa75f599b5bf	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:16:39.020Z	2026-12-23T07:16:39.020Z
evt_fd11df91d4714f82b8a7b4b1b5083c67	\N	credential	sap_2d2948f5487e490e8519c25188a6bc6e	credential.issued	act_841947fa40ed46809e04cbfd4763bf8c	为 窦立阳 签发凭据	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T07:16:51.735Z	2026-12-23T07:16:51.735Z
evt_139dc4192bb5414198d8e7c2ca9d151f	\N	credential	sap_1e07cd38377b4def9b5bcd352215afd7	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:17:14.678Z	2026-12-23T07:17:14.678Z
evt_f94491a602aa48bd9a8f77ed1a0ebbaa	\N	credential	sap_4df8a519275644d0ba0d1237a51dfb26	credential.revoked	act_841947fa40ed46809e04cbfd4763bf8c	换码：旧凭证立即失效	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T07:17:14.758Z	2026-12-23T07:17:14.758Z
evt_56560300decc48b88248e26bfc98af91	\N	credential	sap_2d2948f5487e490e8519c25188a6bc6e	credential.revoked	act_841947fa40ed46809e04cbfd4763bf8c	换码：旧凭证立即失效	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T07:17:14.758Z	2026-12-23T07:17:14.758Z
evt_47555a00d00f49dd931a03b32e2e95b0	\N	credential	sap_ae754922487e4e8b8b9626325bb9db71	credential.issued	act_841947fa40ed46809e04cbfd4763bf8c	为 窦立阳 签发凭据	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T07:17:14.787Z	2026-12-23T07:17:14.787Z
evt_9d11e89a9c214db0a2d6527fd2303b45	\N	credential	sap_054ede00100c41cb8ad78482325eee50	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:21:22.902Z	2026-12-23T07:21:22.902Z
evt_7ff2dfac64cf41b198ee320fb41b7838	\N	credential	sap_f31700b384df4e8ea4ce91edb24ab603	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:21:23.462Z	2026-12-23T07:21:23.462Z
evt_c60a62c0f4a847fea0e20bd1e30d1721	\N	credential	sap_68372bbc0fcc4dd9a7b92c8f7dbb034b	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:21:46.077Z	2026-12-23T07:21:46.077Z
evt_fcfc82856b6e430b93536a65955e30d9	\N	credential	sap_8dd225bdb68340b1b4f5cd4ecbbbf34d	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:28:13.955Z	2026-12-23T07:28:13.955Z
evt_84e6727960c649b4854ee0a63d55f78b	\N	credential	sap_0ffe7d51688f46d7b5379d4af19edf69	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:44:13.847Z	2026-12-23T07:44:13.847Z
evt_33bbdb14bbd14a19930060a8fba3732a	\N	credential	sap_9dc590675e33455eb18a0f7ef2de3361	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:50.170Z	2026-12-23T07:47:50.170Z
evt_da9c95498bcf4c0f91c9b9dc7d89843d	\N	credential	sap_0322a2baa9da437d8a35409d696c0efa	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:58.777Z	2026-12-23T07:47:58.777Z
evt_39479d698dbf40758c9a47bbb1cbeb24	\N	credential	sap_000368aa5d8046e18a1443154ba145c6	credential.revoked	act_771c407e5de34f1687bf55c73261fbc7	换码：旧凭证立即失效	["act_771c407e5de34f1687bf55c73261fbc7"]	2026-12-23T07:47:58.880Z	2026-12-23T07:47:58.880Z
evt_6ce0a8ab96fc4d06b19913d4adfd79cd	\N	credential	sap_2a48423d734844b8a344a6dc2e01b298	credential.issued	act_771c407e5de34f1687bf55c73261fbc7	为 李家旺 签发凭据	["act_771c407e5de34f1687bf55c73261fbc7"]	2026-12-23T07:47:58.895Z	2026-12-23T07:47:58.895Z
evt_aaa90443582b4e77bbc5b0b33936da30	\N	credential	sap_69989fb31cbb4bae9e91458685420613	credential.revoked	act_1043833c5d924e3ba854f263f030667e	换码：旧凭证立即失效	["act_1043833c5d924e3ba854f263f030667e"]	2026-12-23T07:47:58.946Z	2026-12-23T07:47:58.946Z
evt_7d47dd63669348dcbdc0950daf866737	\N	credential	sap_deaaeebbe3c04d66a1114f7ccf104334	credential.issued	act_1043833c5d924e3ba854f263f030667e	为 赵胜亚 签发凭据	["act_1043833c5d924e3ba854f263f030667e"]	2026-12-23T07:47:58.960Z	2026-12-23T07:47:58.960Z
evt_17955f4be4cb4080ab8903499d5aca66	\N	credential	sap_ea642f0bf9c34d8c8af70068c6fa08c2	credential.revoked	act_819a343fbe894e0b88fe42da84dd54f8	换码：旧凭证立即失效	["act_819a343fbe894e0b88fe42da84dd54f8"]	2026-12-23T07:47:58.992Z	2026-12-23T07:47:58.992Z
evt_3b089902b8ba41028c239a68209289be	\N	credential	sap_240fff2a08404660ad1d46fb5ba50491	credential.issued	act_819a343fbe894e0b88fe42da84dd54f8	为 朱焓钊 签发凭据	["act_819a343fbe894e0b88fe42da84dd54f8"]	2026-12-23T07:47:59.006Z	2026-12-23T07:47:59.006Z
evt_862a0adc159747eb8b6ab47fb8fa130e	\N	credential	sap_6d891eeaef1745648af1ff214d907f22	credential.revoked	act_e49ace4be73e4c5a80281caf82b52fc0	换码：旧凭证立即失效	["act_e49ace4be73e4c5a80281caf82b52fc0"]	2026-12-23T07:47:59.045Z	2026-12-23T07:47:59.045Z
evt_f8c14b01145f49f8b86747ab4c402780	\N	credential	sap_94c29b53163640d1a8b7e20ebc3190c9	credential.issued	act_e49ace4be73e4c5a80281caf82b52fc0	为 王岩 签发凭据	["act_e49ace4be73e4c5a80281caf82b52fc0"]	2026-12-23T07:47:59.060Z	2026-12-23T07:47:59.060Z
evt_64593144af82476baccafdbd045bdde1	\N	credential	sap_17d427166ebb4138859e2811a3bf6145	credential.revoked	act_b60d3e2f12844abcb8a51b6f38b8d569	换码：旧凭证立即失效	["act_b60d3e2f12844abcb8a51b6f38b8d569"]	2026-12-23T07:47:59.100Z	2026-12-23T07:47:59.100Z
evt_d7fbd004254143a7a813b60937537c63	\N	credential	sap_b6384d08acca4227897f3376c78334c1	credential.issued	act_b60d3e2f12844abcb8a51b6f38b8d569	为 李小昆 签发凭据	["act_b60d3e2f12844abcb8a51b6f38b8d569"]	2026-12-23T07:47:59.115Z	2026-12-23T07:47:59.115Z
evt_e6be2e0f02cf4632821b32bd5e4c4777	\N	credential	sap_3d8c3c73aca84f01963b0816ec6f9c1b	credential.revoked	act_a087a4beb12640769a9f14ded2bd5ab0	换码：旧凭证立即失效	["act_a087a4beb12640769a9f14ded2bd5ab0"]	2026-12-23T07:47:59.158Z	2026-12-23T07:47:59.158Z
evt_23190318050c4ecc959d1d3140f09c21	\N	credential	sap_720d1235c59e455e87d79d70b1561c94	credential.issued	act_a087a4beb12640769a9f14ded2bd5ab0	为 张顺坤 签发凭据	["act_a087a4beb12640769a9f14ded2bd5ab0"]	2026-12-23T07:47:59.188Z	2026-12-23T07:47:59.188Z
evt_f345bd1257764d049ce96bc9fb19bccc	\N	credential	sap_261691983670460c8a34d38566b1b9e4	credential.revoked	act_29e0baef806147ddb58b5e2225aed5ff	换码：旧凭证立即失效	["act_29e0baef806147ddb58b5e2225aed5ff"]	2026-12-23T07:47:59.237Z	2026-12-23T07:47:59.237Z
evt_83503c02992847e590c41a0cc27df1b6	\N	credential	sap_1502b134ed72404fbaca649195b5ba67	credential.issued	act_29e0baef806147ddb58b5e2225aed5ff	为 徐甜甜 签发凭据	["act_29e0baef806147ddb58b5e2225aed5ff"]	2026-12-23T07:47:59.263Z	2026-12-23T07:47:59.263Z
evt_f3ee89f1e7cb47eb93f7b186fe948a4e	\N	credential	sap_c96d669c0f81484fb0c8da7331a9604c	credential.revoked	act_fc8368d47d38447a808a3569bedf593b	换码：旧凭证立即失效	["act_fc8368d47d38447a808a3569bedf593b"]	2026-12-23T07:47:59.318Z	2026-12-23T07:47:59.318Z
evt_baaee36bb6d74fcd9ba081c636c0ee82	\N	credential	sap_9d22135a2c9349ea834ca982849bf36a	credential.issued	act_fc8368d47d38447a808a3569bedf593b	为 刘天一 签发凭据	["act_fc8368d47d38447a808a3569bedf593b"]	2026-12-23T07:47:59.350Z	2026-12-23T07:47:59.350Z
evt_a9e9689274b143659ecba0c962d812e6	\N	credential	sap_7c98ae90f24f4c1b850cba6daeb87c09	credential.revoked	act_b5ccf6cb5acf4a2db42e67429b052177	换码：旧凭证立即失效	["act_b5ccf6cb5acf4a2db42e67429b052177"]	2026-12-23T07:47:59.415Z	2026-12-23T07:47:59.415Z
evt_4da5c699ac3a4af1b6f1b9317c1bf85d	\N	credential	sap_33616dbcfac24652b074fdbd29ee0979	credential.issued	act_b5ccf6cb5acf4a2db42e67429b052177	为 刘情 签发凭据	["act_b5ccf6cb5acf4a2db42e67429b052177"]	2026-12-23T07:47:59.438Z	2026-12-23T07:47:59.438Z
evt_8b183108c627439f9043e9f149d9f8b4	\N	credential	sap_56335af37ab043968c89a3acac2e2d22	credential.revoked	act_101a8394cfdf434a9d60b0f1592ff834	换码：旧凭证立即失效	["act_101a8394cfdf434a9d60b0f1592ff834"]	2026-12-23T07:47:59.473Z	2026-12-23T07:47:59.473Z
evt_d43594599765473099cbd93e2aaf8969	\N	credential	sap_34d9aa9214134913b3a8f74dbcf282e7	credential.issued	act_101a8394cfdf434a9d60b0f1592ff834	为 董睿 签发凭据	["act_101a8394cfdf434a9d60b0f1592ff834"]	2026-12-23T07:47:59.491Z	2026-12-23T07:47:59.491Z
evt_22d00e8ddba44f22a91bfc1db1da9b73	\N	credential	sap_0c171339f829448381e33b9841a0c961	credential.revoked	act_599e718286f04a5e8ba99a98f7e451a4	换码：旧凭证立即失效	["act_599e718286f04a5e8ba99a98f7e451a4"]	2026-12-23T07:47:59.541Z	2026-12-23T07:47:59.541Z
evt_6f0b58264a3242899be848c772755eb1	\N	credential	sap_0a6ed8d9906b4829b33b73aca5681aca	credential.issued	act_599e718286f04a5e8ba99a98f7e451a4	为 胡民超 签发凭据	["act_599e718286f04a5e8ba99a98f7e451a4"]	2026-12-23T07:47:59.559Z	2026-12-23T07:47:59.559Z
evt_a13efaa518074773a2886c5904aaa111	\N	credential	sap_b74ce5d36272485eb3c7a97bad4311f8	credential.revoked	act_e7ba4baf9b5f484c92ae64b3f294938f	换码：旧凭证立即失效	["act_e7ba4baf9b5f484c92ae64b3f294938f"]	2026-12-23T07:47:59.608Z	2026-12-23T07:47:59.608Z
evt_6cb817476e6c4b55b18795f07fd4f092	\N	credential	sap_7d11052c8a58458aad222319005ea8c0	credential.issued	act_e7ba4baf9b5f484c92ae64b3f294938f	为 任文嘉 签发凭据	["act_e7ba4baf9b5f484c92ae64b3f294938f"]	2026-12-23T07:47:59.628Z	2026-12-23T07:47:59.628Z
evt_39b0aa292d9e4c78a4adb09091950266	\N	credential	sap_ae754922487e4e8b8b9626325bb9db71	credential.revoked	act_841947fa40ed46809e04cbfd4763bf8c	换码：旧凭证立即失效	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T07:47:59.667Z	2026-12-23T07:47:59.667Z
evt_a8aa22546ecc4cd3b4c6540630d35e6c	\N	credential	sap_203bc30be0c246a3b5f27c67517ae4fa	credential.issued	act_841947fa40ed46809e04cbfd4763bf8c	为 窦立阳 签发凭据	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T07:47:59.684Z	2026-12-23T07:47:59.684Z
evt_03fcdf021a9d4156a7e0081614d0fafb	\N	credential	sap_f11f7e3cf01e42418ddb6526d4a31983	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_594cc43becd44535b13bf2086b531ca8	\N	credential	sap_707c23d20bdb4d64a6714dcadfaccadd	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_73a107f1e79b4a33b3e8a9c191106dc2	\N	credential	sap_5731262868d24a728bad66b26ae24c56	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_f638a1f62ac94deca57a687d12e5900d	\N	credential	sap_718c0d5514c544e09d4d74f0e443d895	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_80d4cd966c56468e87c680eee1001504	\N	credential	sap_d154fecd04594195822c825e8c6bd832	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_7fbb0d966c8c4db38ada46a33f2dfad0	\N	credential	sap_68cce1e3d0d74a7c9be7603ad0fa5350	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_b304aeccee6c4386a02a93dd3d751d72	\N	credential	sap_2151d5a7e47446d4afddc68ccbe6442a	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_89df9aca214b4b79932591ebc1f8d41f	\N	credential	sap_ee03eb4ad04e4181a00dde97a2eb44ca	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_32d8bc41542c4c1d94e338e53f86be27	\N	credential	sap_706ae6e4287b4394a2eb3a8ef26e0d55	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_4eca6cc5e0c84b36850154cb6c8576d9	\N	credential	sap_d33fea58f45e4f52985c28bad7b16d4b	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_2f9f3ebcd95847f0a99566f2a81b5721	\N	credential	sap_69eeee9c155c4f2292235cbf717cd40e	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_a045239cf5a4483a8f6472fd262e737e	\N	credential	sap_ac5a1bfbc05e41a08774dca393518ce5	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_039b3d8df7c2445690c1503b3c1b8ce3	\N	credential	sap_beeb4ff6f02a44cea2bcb011f485920f	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_91d0d99180174915b467a8ad81713dd6	\N	credential	sap_e344b9c9b9ec492d855f4ae415d82c8d	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_6c2d3e66e5a54ff298c53c5241ac723b	\N	credential	sap_86b7628151ea40cd95fc31bd1a3a768b	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_43598cd7c0934b5092e6acd7b7b9188d	\N	credential	sap_69807e2cbe964677aae7010a70bd03ad	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_46c8bab536c648d980d4892155dd51c0	\N	credential	sap_3a3bd72158a349c69e12a5fe33118103	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_2f7ec6901b3a41b392fce4807c07cad6	\N	credential	sap_8082b491c9bd485bb95c712a78d3fd6f	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_33deb17437ef4b5db7ccae572a19022d	\N	credential	sap_cf760ee6d1af48e3b187c9600d0518ff	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_17fa0ef3214d4a4b9ca8c02b5ff31191	\N	credential	sap_54906c610f1c45618912cf02db8e2b8a	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_6b7984473b1e46898e5d68bd32e5ae0a	\N	credential	sap_0f91e42093d344849093cc2b3a63c3b3	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_a8aa7904f18d47dfb13edf76165c2f5f	\N	credential	sap_5b7cc41cb6374779b088e3c3123fcf49	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_4ddd751a0f184e11bb569900680a01e3	\N	credential	sap_adcb619e4c6f479eb3650e582c75c1e2	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_6243955bb1194a11a80baa991d9497d7	\N	credential	sap_f50e2291678c4f518cf76b0cc314cb2a	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_ae303b4881644dc79954999e465e5e1e	\N	credential	sap_710551897e45407e8ece39bee7d65fbf	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_2e80fec10d6b408389ba53677eb07ef8	\N	credential	sap_a2a4600c44654f3fa90a94db42f8804d	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_0b0b0846b90243eeb92a20dfcfc6e6b3	\N	credential	sap_98b4b26cce9f4bf7929af4f4b5b5741f	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_2e420e0f8f3e49ba9a70ec1694030b4e	\N	credential	sap_3944ff63b60840ccab2fdba1ad653c8d	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_2399ae67a0ca478f932ad8d477421142	\N	credential	sap_89673d81ddd444ae876c187615020b61	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_c96a7bbbf5184c9aa8747f2dcf142ced	\N	credential	sap_b82f6f90b10c442b8a9cd480b79fd485	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_f9d4c73f7b8f4058bfc9e3778450241c	\N	credential	sap_7793c853d9704d4c805f5deb821bee05	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_32b1667225a64748926730798384bb1f	\N	credential	sap_9bcb9dd79f32475a91481cd4ebc6c697	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_006da5484a0d4043bf64423e82f44845	\N	credential	sap_98b3e785ba6d41b1bb4ddd652b869b91	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_755bcf14bbc649cfa289c433e63e2186	\N	credential	sap_0593f13c0cf4495d8a81f7fae121f2a2	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_6df0b9665b7b4d42a10b58f87825671a	\N	credential	sap_9d354afd57d94a4fb13c988ab9d92f53	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_26950363297c4372a08b0f1892e7c32b	\N	credential	sap_7ad833f255fa459e8915fa07d37385f5	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_23af0bd2e03b48f8bb4481c8801c06c0	\N	credential	sap_d95545e5917341279669cacbf65e8464	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_8a87d20d2a974b0f9a7c7cc4e35cf313	\N	credential	sap_80119b8ceb90493e93124eee555ccfc0	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_bbc1c3de402e48a6a05e9a7b9911d28b	\N	credential	sap_eb85039e91ec49c48a1e5911ffc570f0	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_3309bd23305b461e9a42ba4314e0eaab	\N	credential	sap_d28a99c4b7e749beab9baa75f599b5bf	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_9509f062b8824c0fac7ccd86c3ece4bb	\N	credential	sap_1e07cd38377b4def9b5bcd352215afd7	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_96b2563ce7124b68a91550027fdcdb32	\N	credential	sap_054ede00100c41cb8ad78482325eee50	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_c221a1d8bdc3439691a2388e124022bc	\N	credential	sap_f31700b384df4e8ea4ce91edb24ab603	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_9324a6c4e45145dc95b629b08c43fe8c	\N	credential	sap_68372bbc0fcc4dd9a7b92c8f7dbb034b	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_775e5bcb8b57417681aaab97b74fc485	\N	credential	sap_8dd225bdb68340b1b4f5cd4ecbbbf34d	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_31d514cf4c4144f28fac635e0d782582	\N	credential	sap_0ffe7d51688f46d7b5379d4af19edf69	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_62dbce8f7127414c9359376e240db71f	\N	credential	sap_9dc590675e33455eb18a0f7ef2de3361	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_cfc5540587374964b1b08c7c48a6675f	\N	credential	sap_0322a2baa9da437d8a35409d696c0efa	credential.revoked	act_3f97270547c6444693cfab5e6d566a37	换码：旧凭证立即失效	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:47:59.721Z	2026-12-23T07:47:59.721Z
evt_204c445e90cd4407b75f99d85f07bc75	\N	credential	sap_80cce285a6854f718b0c1e0b03be5bf5	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:48:00.581Z	2026-12-23T07:48:00.581Z
evt_a693fd6ccea846d8af4ef46864c6a9b0	\N	credential	sap_ecfa86eb836b4bf0aca4c3f2ad0de98c	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:48:14.561Z	2026-12-23T07:48:14.561Z
evt_5295a5127de345249283977c8832c367	\N	credential	sap_960cbf1ac67148ad952c237354f12c51	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:50:56.142Z	2026-12-23T07:50:56.142Z
evt_c91ee0e880e843f5aae22991effd8777	\N	credential	sap_f08ea7675bbe4371ba5dd16947d5269a	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:51:30.217Z	2026-12-23T07:51:30.217Z
evt_e17ae90ce7394c55903e2869262d95ad	\N	credential	sap_d99470dc8a914ca8bf47e32a34d480d3	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T07:53:37.383Z	2026-12-23T07:53:37.383Z
evt_12073dd4dd5f4bbcbc4b1e98fb211ee6	\N	credential	sap_93604c36895e47e7be7f1b9e2e571a1e	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:00:15.591Z	2026-12-23T08:00:15.591Z
evt_77f11d62c97e4f1bbad640d5e2c703d6	\N	credential	sap_7df11c1c3570448aaf58d890a4f3956b	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:01:27.623Z	2026-12-23T08:01:27.623Z
evt_81eb91b3ea9c4a509bffe47650756eb1	\N	credential	sap_7fd911aa29c44bd99de87b8f5dbff09d	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:02:46.025Z	2026-12-23T08:02:46.025Z
evt_504af6fe1e1744768dcaf490fe349f2f	\N	credential	sap_f8633b5cdd3f4a4781382a9c48540c9e	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:02:46.769Z	2026-12-23T08:02:46.769Z
evt_eed25cfa343842888bd9ea7c3252ac6b	\N	credential	sap_f6bba8eab89b478299d3f4d567b7c459	credential.issued	act_841947fa40ed46809e04cbfd4763bf8c	为 窦立阳 签发凭据	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T08:02:46.816Z	2026-12-23T08:02:46.816Z
evt_824f2b798301483da8f4f4c83294c434	\N	credential	sap_9e8c47cf5a5d446fadc29ea33dcc42a1	credential.issued	act_e7ba4baf9b5f484c92ae64b3f294938f	为 任文嘉 签发凭据	["act_e7ba4baf9b5f484c92ae64b3f294938f"]	2026-12-23T08:02:46.865Z	2026-12-23T08:02:46.865Z
evt_cb281203d0f14cbeab7ace402aed993a	\N	credential	sap_1a1bc3d4185f4224bd70d07c3b0cd149	credential.issued	act_771c407e5de34f1687bf55c73261fbc7	为 李家旺 签发凭据	["act_771c407e5de34f1687bf55c73261fbc7"]	2026-12-23T08:02:46.913Z	2026-12-23T08:02:46.913Z
evt_86c31c116a8446fba2a41068b7952475	\N	credential	sap_8410e7ffadf84cefbd0a08acb6d7c562	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:04:14.484Z	2026-12-23T08:04:14.484Z
evt_be8e431165bd432784af3ebfb7861390	\N	credential	sap_a2f25037144b49188b9b6f0ee1140ab5	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:04:14.870Z	2026-12-23T08:04:14.870Z
evt_2cc58ca25aac4e8fb8c4f7158e06502f	\N	credential	sap_25cedfe7f6ba4bd798e950e9cf6d85d5	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:04:54.304Z	2026-12-23T08:04:54.304Z
evt_1d8b4a36da2b4e4eb87d3135879c40df	\N	credential	sap_e050e40d4ebc45b0a5bbbe586636b361	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:04:54.379Z	2026-12-23T08:04:54.379Z
evt_567a3bbe98e64114b8921e359097a2c9	\N	credential	sap_0b1edd86dc664563976ea1de25b6f785	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:07:59.524Z	2026-12-23T08:07:59.524Z
evt_b4db02188c0a41129088d502e8a1e711	\N	credential	sap_a2b71cfab92b4bcaa84331559dadeae5	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:09:07.574Z	2026-12-23T08:09:07.574Z
evt_54181475ba6540b68f8668ce09ed0488	\N	credential	sap_4691fe79a6104710b36473cad648057c	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:09:13.138Z	2026-12-23T08:09:13.138Z
evt_f62a37d4589b432b85281e782f2b7830	\N	credential	sap_d36a81576a224cf888097c2533222675	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:10:22.974Z	2026-12-23T08:10:22.974Z
evt_93b2f81073654f42ab393de0005e7203	\N	credential	sap_4129e9f4d9034362aa4e92f4db4a7e8c	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:11:00.814Z	2026-12-23T08:11:00.814Z
evt_83f10ba04d3448fb8d7e92730b8344f9	\N	credential	sap_6580462b0a3d4138986b003c918b489d	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:25:16.134Z	2026-12-23T08:25:16.134Z
evt_69e4e5205bdd4ccdbe0f9761889247eb	\N	credential	sap_497101ec48764e50aff80ed050c24312	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:27:42.548Z	2026-12-23T08:27:42.548Z
evt_8d1c643c09514a72a9b34ce5a5c21430	\N	credential	sap_e016424b0cce4b15abb655e882eb3778	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:28:13.345Z	2026-12-23T08:28:13.345Z
evt_6a3292ce2d914c409b0cca4ae54e6ada	\N	credential	sap_75a21059b0dd4fda9791927f7ba9e55c	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:39:19.642Z	2026-12-23T08:39:19.642Z
evt_20a568c161b74c51bc52ea4a0274456d	\N	credential	sap_8069854edf24482caf7fd37e1a700198	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:39:42.749Z	2026-12-23T08:39:42.749Z
evt_89206827b15348a794a4cb79cc6c3210	\N	credential	sap_14fa3e609fa2457789a79aeaaffc5f88	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:51:49.680Z	2026-12-23T08:51:49.680Z
evt_f3fe121ea405499d88e9318a90684c2f	\N	credential	sap_518e22c652ba41738c27d47f87890923	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:58:19.195Z	2026-12-23T08:58:19.195Z
evt_3930191c30a54a94b8002e49e7cc4b43	\N	credential	sap_b423ddefe4044253a6219b6e1935a650	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:58:31.282Z	2026-12-23T08:58:31.282Z
evt_6b210728d7f04bf2ac55e86fc79f38f0	\N	credential	sap_d20486a6211f4631b0a85324980c33d4	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T08:58:45.331Z	2026-12-23T08:58:45.331Z
evt_6d0831a306d24dc5aa9f7b518064ad30	\N	credential	sap_59dd4d256c2944e182ebb6e911bf4986	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T09:05:05.050Z	2026-12-23T09:05:05.050Z
evt_95839a43bac64a2e87430fe7725f8f52	\N	credential	sap_2996fb9040b347a18c05fa6ef2c9f1a3	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T09:11:51.220Z	2026-12-23T09:11:51.220Z
evt_d4b61699e044497aa86d02c49b45c7e9	\N	credential	sap_62bb69f30c874ecf80e968bb2a88b12e	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T09:14:17.824Z	2026-12-23T09:14:17.824Z
evt_37e2cecc21774543a97e3e506224e3a6	\N	credential	sap_06153bc0a49e4f96970382a094523efd	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T09:14:26.432Z	2026-12-23T09:14:26.432Z
evt_c04a99ce2bb14a599fff383849f1c182	\N	credential	sap_eff08a323d144fa6b768a84cd2a52e10	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T09:16:02.962Z	2026-12-23T09:16:02.962Z
evt_a12f66de1d0d4cbeadeb54f4b8effc70	\N	credential	sap_cc83dc1c3d1049a19c91014090d0f483	credential.issued	act_3f97270547c6444693cfab5e6d566a37	为 admin 签发凭据	["act_3f97270547c6444693cfab5e6d566a37"]	2026-12-23T10:31:41.491Z	2026-12-23T10:31:41.491Z
evt_589281566be1469ca808d899dd891cba	\N	convention_pack	pack_755df537b95e410abe72061892eb9cab	convention_pack.created	rainwater-db-import	创建约定包：实时雨水情数据库接入约定（SL323-2011）	[]	2026-12-24T03:08:26.299Z	2026-12-24T03:08:26.299Z
\.


--
-- Data for Name: delegations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.delegations (delegation_id, agent_actor_id, on_behalf_of, project_id, allowed_actions, valid_from, valid_until, revoked_at, created_by, created_at) FROM stdin;
\.


--
-- Data for Name: diagrams; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.diagrams (diagram_id, project_id, name, kind, parent_diagram_id, parent_node_id, graph, status, created_by, created_at, updated_at) FROM stdin;
dia_83002afbd6f04bd08f864bb7da4f4237	prj_cbc7f98fa1aa4512940854c7c8056e9a	需求到交付	main	\N	\N	{"nodes":[{"node_id":"n1","title":"提出需求","detail":"","kind":"start","x":60,"y":40,"sub_diagram_id":null},{"node_id":"n2","title":"评估影响","detail":"","kind":"step","x":60,"y":160,"sub_diagram_id":"dia_95e004b7733849afb55c2fc434527f2b"},{"node_id":"n3","title":"确认与决定","detail":"","kind":"decision","x":60,"y":280,"sub_diagram_id":null},{"node_id":"n4","title":"拆解任务","detail":"","kind":"step","x":300,"y":280,"sub_diagram_id":null},{"node_id":"n5","title":"认领执行","detail":"","kind":"step","x":300,"y":160,"sub_diagram_id":null},{"node_id":"n6","title":"提交","detail":"","kind":"step","x":540,"y":160,"sub_diagram_id":null},{"node_id":"n7","title":"评审","detail":"","kind":"decision","x":540,"y":280,"sub_diagram_id":"dia_c550eccda41248fe89a1985a3d585e75"},{"node_id":"n8","title":"通过","detail":"","kind":"end","x":540,"y":400,"sub_diagram_id":null}],"edges":[{"edge_id":"e1","from":"n1","to":"n2","label":""},{"edge_id":"e2","from":"n2","to":"n3","label":""},{"edge_id":"e3","from":"n3","to":"n4","label":"需要实施"},{"edge_id":"e4","from":"n4","to":"n5","label":""},{"edge_id":"e5","from":"n5","to":"n6","label":""},{"edge_id":"e6","from":"n6","to":"n7","label":""},{"edge_id":"e7","from":"n7","to":"n8","label":"通过"},{"edge_id":"e8","from":"n7","to":"n5","label":"打回"}]}	draft	演示	2026-11-19T11:48:00.148Z	2026-11-19T11:48:00.210Z
dia_95e004b7733849afb55c2fc434527f2b	prj_cbc7f98fa1aa4512940854c7c8056e9a	影响评估	sub	dia_83002afbd6f04bd08f864bb7da4f4237	n2	{"nodes":[{"node_id":"n1","title":"读主干","detail":"","kind":"start","x":60,"y":40,"sub_diagram_id":null},{"node_id":"n2","title":"判断等级","detail":"","kind":"step","x":60,"y":160,"sub_diagram_id":null},{"node_id":"n3","title":"是否需要变更","detail":"","kind":"decision","x":60,"y":280,"sub_diagram_id":null},{"node_id":"n4","title":"直接实施","detail":"","kind":"end","x":300,"y":240,"sub_diagram_id":null},{"node_id":"n5","title":"记录主干变更","detail":"","kind":"end","x":300,"y":360,"sub_diagram_id":null}],"edges":[{"edge_id":"e1","from":"n1","to":"n2","label":""},{"edge_id":"e2","from":"n2","to":"n3","label":""},{"edge_id":"e3","from":"n3","to":"n4","label":"不需要"},{"edge_id":"e4","from":"n3","to":"n5","label":"需要"}]}	draft	演示	2026-11-19T11:48:00.170Z	2026-11-19T11:48:00.170Z
dia_c550eccda41248fe89a1985a3d585e75	prj_cbc7f98fa1aa4512940854c7c8056e9a	评审	sub	dia_83002afbd6f04bd08f864bb7da4f4237	n7	{"nodes":[{"node_id":"n1","title":"核对完成条件","detail":"","kind":"start","x":60,"y":40,"sub_diagram_id":null},{"node_id":"n2","title":"是否满足","detail":"","kind":"decision","x":60,"y":160,"sub_diagram_id":null},{"node_id":"n3","title":"通过","detail":"","kind":"end","x":300,"y":120,"sub_diagram_id":null},{"node_id":"n4","title":"打回重做","detail":"","kind":"end","x":300,"y":240,"sub_diagram_id":null}],"edges":[{"edge_id":"e1","from":"n1","to":"n2","label":""},{"edge_id":"e2","from":"n2","to":"n3","label":"满足"},{"edge_id":"e3","from":"n2","to":"n4","label":"不满足"}]}	draft	演示	2026-11-19T11:48:00.200Z	2026-11-19T11:48:00.200Z
\.


--
-- Data for Name: events; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.events (event_id, project_id, object_type, object_id, event_type, actor, occurred_at, recorded_at, reason, refs, created_at) FROM stdin;
evt_5da49e90ef7d4e799838796b44af43e2	prj_cbc7f98fa1aa4512940854c7c8056e9a	project	prj_cbc7f98fa1aa4512940854c7c8056e9a	project.created	演示	2026-11-19T07:03:34.506Z	2026-11-19T07:03:34.519Z	把项目当前有效的决定与影响范围保留下来，让约定变化可追踪。	[]	2026-11-19T07:03:34.519Z
evt_b74a8266680e41ef9c6b8bd157901698	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_item	item_115958c4da91423a86020b010c16de1c	trunk_item.confirmed	演示	2026-11-19T07:03:34.569Z	2026-11-19T07:03:34.572Z	主干条目已确认生效	["item_115958c4da91423a86020b010c16de1c"]	2026-11-19T07:03:34.572Z
evt_0dd34ea28fff433f87fc5d0b124413e3	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_item	item_ddc7474297c24e588c6d6d8150bb29fa	trunk_item.confirmed	演示	2026-11-19T07:03:34.618Z	2026-11-19T07:03:34.620Z	主干条目已确认生效	["item_ddc7474297c24e588c6d6d8150bb29fa"]	2026-11-19T07:03:34.620Z
evt_63ac021ea9224056b6591a2cac5c87a1	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_item	item_0abfe4e66b854a0eb8ba509205f6910b	trunk_item.confirmed	演示	2026-11-19T07:03:34.660Z	2026-11-19T07:03:34.662Z	主干条目已确认生效	["item_0abfe4e66b854a0eb8ba509205f6910b"]	2026-11-19T07:03:34.662Z
evt_312c979abadb43c0a2745e3d4dd358d4	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_item	item_2375a4ffab464548be13f17b463ded15	trunk_item.confirmed	演示	2026-11-19T07:03:34.704Z	2026-11-19T07:03:34.707Z	主干条目已确认生效	["item_2375a4ffab464548be13f17b463ded15"]	2026-11-19T07:03:34.707Z
evt_568369b8b1fb40d3bf271b34bb3cb598	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_item	item_417fc1f8947f464988657015d4fdd589	trunk_item.confirmed	演示	2026-11-19T07:03:34.747Z	2026-11-19T07:03:34.750Z	主干条目已确认生效	["item_417fc1f8947f464988657015d4fdd589"]	2026-11-19T07:03:34.750Z
evt_128038406a4b460aa3f3f52402a539df	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_9ef67e6ca2594673b370aec02df492e6	requirement.submitted	演示	2026-11-19T07:03:34.771Z	2026-11-19T07:03:34.783Z	\N	[]	2026-11-19T07:03:34.783Z
evt_659cd79620ac4d44b1304602b44e6d17	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_645c5e46d3d945ae85034285e8df8ce8	requirement.submitted	演示	2026-11-19T07:03:34.798Z	2026-11-19T07:03:34.810Z	\N	[]	2026-11-19T07:03:34.810Z
evt_9dcc0512c6344b3ca425563b35fe3e56	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_12f632a4339a4d1899c93102614343fb	requirement.submitted	演示	2026-11-19T07:03:34.824Z	2026-11-19T07:03:34.834Z	\N	[]	2026-11-19T07:03:34.834Z
evt_f4a0509d82a94532be23aa21b956c239	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_9ef67e6ca2594673b370aec02df492e6	requirement.updated	演示架构师	2026-11-19T07:03:34.871Z	2026-11-19T07:03:34.871Z	评估完成：relevel	["req_9ef67e6ca2594673b370aec02df492e6"]	2026-11-19T07:03:34.871Z
evt_491a7383847a41c59df83e751f31ee5d	prj_cbc7f98fa1aa4512940854c7c8056e9a	assessment	asm_4916258fbb1e417d83ba0ddc865dd513	assessment.created	演示架构师	2026-11-19T07:03:34.850Z	2026-11-19T07:03:34.883Z	页面与接口前缀会影响所有客户端和深链刷新。	["req_9ef67e6ca2594673b370aec02df492e6"]	2026-11-19T07:03:34.883Z
evt_9e7f7884324d4bb78aaafc098a76119a	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_9ef67e6ca2594673b370aec02df492e6	requirement.updated	演示负责人	2026-11-19T07:03:34.920Z	2026-11-19T07:03:34.920Z	统一 URL 属于公共接口约定，影响全部调用方。	["req_9ef67e6ca2594673b370aec02df492e6"]	2026-11-19T07:03:34.920Z
evt_5cee4f9b4871489b869ff7e6d72f6dc5	prj_cbc7f98fa1aa4512940854c7c8056e9a	decision	dec_e7d567ceb063420b93d9fe726b8153e6	decision.confirmed	演示负责人	2026-11-19T07:03:34.900Z	2026-11-19T07:03:34.931Z	统一 URL 属于公共接口约定，影响全部调用方。	["req_9ef67e6ca2594673b370aec02df492e6"]	2026-11-19T07:03:34.931Z
evt_4909ef32561b45e4bdf7afe1ba9baca1	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	task.created	演示	2026-11-19T07:03:34.969Z	2026-11-19T07:03:34.971Z	迁移路由与 API 前缀，旧路径返回迁移提示。	["req_9ef67e6ca2594673b370aec02df492e6"]	2026-11-19T07:03:34.971Z
evt_8a86a941797e4925a4071370b27ff437	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	task.updated	演示	2026-11-19T07:03:34.972Z	2026-11-19T07:03:34.973Z	任务拆解后开放	["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c"]	2026-11-19T07:03:34.973Z
evt_34e532fb73f0406cad91c186a1e2edeb	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	claim.claimed	演示开发者A	2026-11-19T07:03:34.987Z	2026-11-19T07:03:34.988Z	认领任务	["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","clm_21e8d0e12a4349a9a219c44556c4e713"]	2026-11-19T07:03:34.988Z
evt_cdf7a8c6f4ea4a5b87e4ad154ca158a8	prj_cbc7f98fa1aa4512940854c7c8056e9a	submission	sub_92cab1653f86405eaac692b5bc922f28	submission.created	演示开发者A	2026-11-19T07:03:35.002Z	2026-11-19T07:03:35.004Z	完成接口前缀迁移，但遗漏页面深链回落。	["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","clm_21e8d0e12a4349a9a219c44556c4e713"]	2026-11-19T07:03:35.004Z
evt_fedbfc184e8f4a28be9ce96ad4f59c30	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	task.released	演示评审者	2026-11-19T07:03:35.024Z	2026-11-19T07:03:35.027Z	未满足“新前缀下深链刷新可用”。	["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c"]	2026-11-19T07:03:35.027Z
evt_b86440ce71a7452f896b29160f5f8811	prj_cbc7f98fa1aa4512940854c7c8056e9a	review	rev_b7ab1b313a264f6a870a7a38a3574095	review.rejected	演示评审者	2026-11-19T07:03:35.024Z	2026-11-19T07:03:35.028Z	未满足“新前缀下深链刷新可用”。	["sub_92cab1653f86405eaac692b5bc922f28","task_f98ac1bf61444b5d9e18aa2b1c7dfa9c"]	2026-11-19T07:03:35.028Z
evt_728d63cc7c1447ee90cd523200f16b7a	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	claim.claimed	演示开发者B	2026-11-19T07:03:35.051Z	2026-11-19T07:03:35.052Z	认领任务	["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","clm_fbda24376e754f02ad1719aca2725ed7"]	2026-11-19T07:03:35.052Z
evt_78b84828ed134f2a813319c8a1eba9ff	prj_cbc7f98fa1aa4512940854c7c8056e9a	submission	sub_9eab7438fc8e45bf8f3d577f1f647917	submission.created	演示开发者B	2026-11-19T07:03:35.065Z	2026-11-19T07:03:35.067Z	补齐 SPA 深链回落并完成旧路径迁移提示。	["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","clm_fbda24376e754f02ad1719aca2725ed7"]	2026-11-19T07:03:35.067Z
evt_5d0e9f5257874c6b9cddd29ec65df333	prj_cbc7f98fa1aa4512940854c7c8056e9a	review	rev_4de684bc10a5471b82a18ff320af320d	review.confirmed	演示评审者	2026-11-19T07:03:35.086Z	2026-11-19T07:03:35.090Z	两条完成条件均已满足。	["sub_9eab7438fc8e45bf8f3d577f1f647917","task_f98ac1bf61444b5d9e18aa2b1c7dfa9c"]	2026-11-19T07:03:35.090Z
evt_cfae6630a0c342f490ac61b35d9a2c37	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_change	chg_420512ace2964b0da990ddb809c82c75	change.proposed	演示	2026-11-19T07:03:35.110Z	2026-11-19T07:03:35.113Z	从 CRUD 面板改为围绕主干与影响的工作台。	["item_ddc7474297c24e588c6d6d8150bb29fa","item_00da1e2993ad47279daa4e85350f02b3"]	2026-11-19T07:03:35.113Z
evt_0e1fe00703e84821b4dc550411b2d5db	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_change	chg_420512ace2964b0da990ddb809c82c75	change.confirmed	演示	2026-11-19T07:03:35.133Z	2026-11-19T07:03:35.136Z	变更已确认，生效时间：未指定	["chg_420512ace2964b0da990ddb809c82c75","item_ddc7474297c24e588c6d6d8150bb29fa","item_00da1e2993ad47279daa4e85350f02b3"]	2026-11-19T07:03:35.136Z
evt_396e3c803fb2458c988dd35bdbe3e320	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_item	item_00da1e2993ad47279daa4e85350f02b3	trunk_item.confirmed	演示	2026-11-19T07:03:35.171Z	2026-11-19T07:03:35.174Z	变更 chg_420512ace2964b0da990ddb809c82c75 生效，新条目开始生效	["item_00da1e2993ad47279daa4e85350f02b3","chg_420512ace2964b0da990ddb809c82c75"]	2026-11-19T07:03:35.174Z
evt_ea44905ef81a485aaa7ff2d4c1ae5fcf	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_item	item_ddc7474297c24e588c6d6d8150bb29fa	trunk_item.superseded	演示	2026-11-19T07:03:35.171Z	2026-11-19T07:03:35.175Z	被新条目替代：item_00da1e2993ad47279daa4e85350f02b3	["item_ddc7474297c24e588c6d6d8150bb29fa","item_00da1e2993ad47279daa4e85350f02b3","chg_420512ace2964b0da990ddb809c82c75"]	2026-11-19T07:03:35.175Z
evt_8b56c768a5f144f38d5fc5168151a022	prj_cbc7f98fa1aa4512940854c7c8056e9a	trunk_change	chg_420512ace2964b0da990ddb809c82c75	change.confirmed	演示	2026-11-19T07:03:35.171Z	2026-11-19T07:03:35.176Z	变更已生效：新条目 active，旧条目 superseded	["chg_420512ace2964b0da990ddb809c82c75","item_ddc7474297c24e588c6d6d8150bb29fa","item_00da1e2993ad47279daa4e85350f02b3"]	2026-11-19T07:03:35.176Z
evt_27df5a74561f42b08042e0bfef6c01d3	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	claim.expired	演示开发者B	2026-11-19T09:05:45.275Z	2026-11-19T09:05:45.302Z	lease_expired	["clm_fbda24376e754f02ad1719aca2725ed7"]	2026-11-19T09:05:45.302Z
evt_93fe3ac032cc4e7cbdfca26669a3028f	prj_cbc7f98fa1aa4512940854c7c8056e9a	convention_pack	pack_c037ba78f1a848eebc85f344bb5d3b9a	convention_pack.created	演示	2026-11-19T09:09:46.946Z	2026-11-19T09:09:46.963Z	演示：API 约定	[]	2026-11-19T09:09:46.963Z
evt_b9cb6513d6ed49b384dc2376bd463e82	prj_cbc7f98fa1aa4512940854c7c8056e9a	convention_pack	pack_c037ba78f1a848eebc85f344bb5d3b9a	convention_pack.activated	演示	2026-11-19T09:09:46.977Z	2026-11-19T09:09:46.978Z	演示启用	[]	2026-11-19T09:09:46.978Z
evt_a086e05f4cac468e8e54987fe1b0aabf	prj_cbc7f98fa1aa4512940854c7c8056e9a	workflow_template	wft_53dc978543664c1c856528fc379b9d62	workflow_template.created	演示	2026-11-19T09:09:46.998Z	2026-11-19T09:09:47.014Z	contract-first-api	[]	2026-11-19T09:09:47.014Z
evt_69206264c8914a0280964c1362bfa0a6	prj_cbc7f98fa1aa4512940854c7c8056e9a	workflow_template	wft_53dc978543664c1c856528fc379b9d62	workflow_template.activated	演示	2026-11-19T09:09:47.023Z	2026-11-19T09:09:47.040Z	启用内置 contract-first-api 编排模板	[]	2026-11-19T09:09:47.040Z
evt_de5b86a215f54049a0741ffa1ceffe0b	prj_cbc7f98fa1aa4512940854c7c8056e9a	artifact	art_619699d8f9b94d1e8d292f6c63989a63	artifact.created	演示	2026-11-19T09:09:47.063Z	2026-11-19T09:09:47.074Z	创建制品：演示订单 API v1	[]	2026-11-19T09:09:47.074Z
evt_b0aece9869c74d3bbd410ce9f360aa00	prj_cbc7f98fa1aa4512940854c7c8056e9a	artifact	art_619699d8f9b94d1e8d292f6c63989a63	artifact.published	演示	2026-11-19T09:09:47.091Z	2026-11-19T09:09:47.093Z	首版	[]	2026-11-19T09:09:47.093Z
evt_1cb9b701c7564d5fa9de04472700e77a	prj_cbc7f98fa1aa4512940854c7c8056e9a	material	mat_3e262de7b1ed438ca0147f90a4141bd4	material.created	演示	2026-11-19T09:09:47.112Z	2026-11-19T09:09:47.122Z	导入材料：演示会议纪要	[]	2026-11-19T09:09:47.122Z
evt_b3b0deca39b44197975340ca826af56f	prj_cbc7f98fa1aa4512940854c7c8056e9a	project_member	act_3e4feb9f11b240eaae0ee2b01acd3f8a	member.added	演示	2026-11-19T09:09:47.197Z	2026-11-19T09:09:47.207Z	角色：owner, direction	["act_3e4feb9f11b240eaae0ee2b01acd3f8a"]	2026-11-19T09:09:47.207Z
evt_e5d1eea9323341c7963c75d3aa0799f3	prj_cbc7f98fa1aa4512940854c7c8056e9a	project_member	act_372ef5d6a485426eb251d1e48fd204a6	member.added	演示	2026-11-19T09:09:47.222Z	2026-11-19T09:09:47.230Z	角色：reviewer, contributor	["act_372ef5d6a485426eb251d1e48fd204a6"]	2026-11-19T09:09:47.230Z
evt_8f3e5bd3cf8145c081ba20896e6c9b04	prj_cbc7f98fa1aa4512940854c7c8056e9a	project_member	act_3648570c016c4e50a5eb33833fc08dd3	member.added	演示	2026-11-19T09:09:47.240Z	2026-11-19T09:09:47.251Z	角色：contributor	["act_3648570c016c4e50a5eb33833fc08dd3"]	2026-11-19T09:09:47.251Z
evt_30483f494e984a81948b1de8fab57892	prj_cbc7f98fa1aa4512940854c7c8056e9a	artifact	art_8c2df6c446b94a719806aeb22e40bf4e	artifact.created	演示	2026-11-19T09:09:47.268Z	2026-11-19T09:09:47.276Z	创建制品：演示订单 API v2	[]	2026-11-19T09:09:47.276Z
evt_5f739665278743cc927d55fc8618386e	prj_cbc7f98fa1aa4512940854c7c8056e9a	artifact	art_8c2df6c446b94a719806aeb22e40bf4e	artifact.published	演示	2026-11-19T09:09:47.292Z	2026-11-19T09:09:47.293Z	新增详情接口	["art_619699d8f9b94d1e8d292f6c63989a63"]	2026-11-19T09:09:47.293Z
evt_51b6e1364702426e9813eccd8c834b6c	prj_cbc7f98fa1aa4512940854c7c8056e9a	impact_item	imp_f9d4bcdd122c4f2eb64193af093ae872	impact_item.created	演示	2026-11-19T09:09:47.321Z	2026-11-19T09:09:47.331Z	契约新增订单详情接口，需确认该任务是否受影响。	["art_8c2df6c446b94a719806aeb22e40bf4e","task_f98ac1bf61444b5d9e18aa2b1c7dfa9c"]	2026-11-19T09:09:47.331Z
evt_d49cc4dae78c40f0bacee5669665f043	prj_cbc7f98fa1aa4512940854c7c8056e9a	project_repository	repo_4995e4ee14434cdf916a4524eb760ad2	repository.created	演示	2026-11-19T09:52:52.446Z	2026-11-19T09:52:52.454Z	superagentplus file://D:/dev/SuperAgentPlusCloud	["file://D:/dev/SuperAgentPlusCloud"]	2026-11-19T09:52:52.454Z
evt_cc96a28d786146b8bcc49330986a8e6e	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_d32e1f3a1450479ba773c4e287df5c2c	fact.received	git	2026-11-19T09:52:53.358Z	2026-11-19T09:52:53.367Z	git/commit:d3a9cb1db3d5010c002e31bd39e8cdcda2bc7e8f	["d3a9cb1db3d5010c002e31bd39e8cdcda2bc7e8f","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.367Z
evt_aa042f7688c9414783476e860f0eb730	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_59902949a9924a528dc6c42f7855b10e	fact.received	git	2026-11-19T09:52:53.386Z	2026-11-19T09:52:53.400Z	git/commit:01d6270143c0b84deb0e359a84fe958eb2b1f6fb	["01d6270143c0b84deb0e359a84fe958eb2b1f6fb","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.400Z
evt_205babebdec44fa1824a3a96b22b8cc7	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_fcf07f391edf4633ab44d63615f1148f	fact.received	git	2026-11-19T09:52:53.415Z	2026-11-19T09:52:53.423Z	git/commit:e50f3a76ace9aafe69ec0ad1b9c250692dff705d	["e50f3a76ace9aafe69ec0ad1b9c250692dff705d","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.423Z
evt_d734040324e04b06a05df7d8248dc404	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_b2972912853041b787c2460a4e7b2608	fact.received	git	2026-11-19T09:52:53.433Z	2026-11-19T09:52:53.440Z	git/commit:a0dda61b8b65830bb8d8be6272821013e0bb2d4d	["a0dda61b8b65830bb8d8be6272821013e0bb2d4d","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.440Z
evt_4ab0443b9de64774b24d4303536eb6f9	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_2c818234ece649bca287b4e8fd8fd7a7	fact.received	git	2026-11-19T09:52:53.449Z	2026-11-19T09:52:53.457Z	git/commit:fb32954b7e86854a03fecca7642aace6700311dc	["fb32954b7e86854a03fecca7642aace6700311dc","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.457Z
evt_7eb7cb98c4ab4d698e726c5e6266b45b	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_d9e19f687e8c4ed09ebc81c10ce85640	fact.received	git	2026-11-19T09:52:53.465Z	2026-11-19T09:52:53.474Z	git/commit:23b2dff107465aed0f5ed011b589a1b08b7820d1	["23b2dff107465aed0f5ed011b589a1b08b7820d1","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.474Z
evt_bac81250b4e74bf7af49548c5af706ea	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_3a0cc77f3e8a4ba1b0108bd702bf7cf2	fact.received	git	2026-11-19T09:52:53.483Z	2026-11-19T09:52:53.490Z	git/commit:6828ed37831c875ead04df7b7ffec05ba97bd4bd	["6828ed37831c875ead04df7b7ffec05ba97bd4bd","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.490Z
evt_ae7b86caf30e4e528e3cf2f4576c7ba4	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_9e563d565c3f4868ae8cdf18bdffed3d	fact.received	git	2026-11-19T09:52:53.499Z	2026-11-19T09:52:53.507Z	git/commit:987f7de24640ff0ed0b5c320125223483a5f917b	["987f7de24640ff0ed0b5c320125223483a5f917b","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.507Z
evt_b33058d09a274f00976c8249a7f2374a	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_f3597c61949b42e69889d6cf60af99aa	fact.received	git	2026-11-19T09:52:53.516Z	2026-11-19T09:52:53.523Z	git/commit:14327f74859d237967862f0d1b045e106bb86422	["14327f74859d237967862f0d1b045e106bb86422","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.523Z
evt_b9f464131af3460ba298f08e3c984935	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_8acc5806ff824b11bd2d5a1de6fd0d3d	fact.received	git	2026-11-19T09:52:53.531Z	2026-11-19T09:52:53.539Z	git/commit:a705189e66ab47b3875fa49012c83a7aaac03c73	["a705189e66ab47b3875fa49012c83a7aaac03c73","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.539Z
evt_1c37e20526aa4009a81298ea7801bb73	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_9551b49c17294c7493f04395a3299ccc	fact.received	git	2026-11-19T09:52:53.552Z	2026-11-19T09:52:53.559Z	git/commit:07a5a632d997ab3e03b3a5fb69378749dd5bf8d1	["07a5a632d997ab3e03b3a5fb69378749dd5bf8d1","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.559Z
evt_e11a09e9e6614a0993f0632be2411a93	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_c99a5ef67e9e4ef99eeb92b8eb924214	fact.received	git	2026-11-19T09:52:53.568Z	2026-11-19T09:52:53.575Z	git/commit:d48d8ece6d333f944629d441bdef79624bb3bee6	["d48d8ece6d333f944629d441bdef79624bb3bee6","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.575Z
evt_79d07d1e4e69401e96445661cb390c80	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_cc775b1dc81c4bc18ad677da212eb240	fact.received	git	2026-11-19T09:52:53.584Z	2026-11-19T09:52:53.593Z	git/commit:b14d0929fed226bc238ae2a4911e3f8fed1914cb	["b14d0929fed226bc238ae2a4911e3f8fed1914cb","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.593Z
evt_3e687675fb934845b0d3d97bab8927ec	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_5f7aa61eacba47fc98425327c39773ac	fact.received	git	2026-11-19T09:52:53.602Z	2026-11-19T09:52:53.609Z	git/commit:ec14adb909a09e0f4d63f91363145f36045b63be	["ec14adb909a09e0f4d63f91363145f36045b63be","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.609Z
evt_91dad8d7f877401eaf513965a70163af	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_53c46873e1cf43b1afac054429ecf05a	fact.received	git	2026-11-19T09:52:53.618Z	2026-11-19T09:52:53.626Z	git/commit:291138d8cdccf35c8539a37788c6ca91d7932474	["291138d8cdccf35c8539a37788c6ca91d7932474","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.626Z
evt_31654e69a2d545f795dd97334f323005	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_a4db4a44bb32431eb5ec7950a14d2bd2	fact.received	git	2026-11-19T09:52:53.635Z	2026-11-19T09:52:53.643Z	git/commit:bd1f1204d32d319d64a82dcfbfe2c2ddca45078c	["bd1f1204d32d319d64a82dcfbfe2c2ddca45078c","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.643Z
evt_409736c3be2c4019a55b129bb67dfe55	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_2efd4707c26c4251aee967b09b30d74d	fact.received	git	2026-11-19T09:52:53.652Z	2026-11-19T09:52:53.660Z	git/commit:96f3ce160c18200edee6a2c9767129c8ff429752	["96f3ce160c18200edee6a2c9767129c8ff429752","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.660Z
evt_571fbe0aa98e4ef7bed4f3e8f93a1139	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_b5bb79c7d320490da972169d6f03c065	fact.received	git	2026-11-19T09:52:53.669Z	2026-11-19T09:52:53.677Z	git/commit:95f85d38c0affc2648c7bd04ac31eb8b3198252b	["95f85d38c0affc2648c7bd04ac31eb8b3198252b","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.677Z
evt_bb76ea5e9bc341afb473d084d63c2bc8	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_9d1b4503134848cfb3aca149e6e0478b	fact.received	git	2026-11-19T09:52:53.687Z	2026-11-19T09:52:53.696Z	git/commit:9956445128440bb285e6b6b68ef7c112c49bf283	["9956445128440bb285e6b6b68ef7c112c49bf283","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.696Z
evt_91054492001b4885bda33b523a8ac6e2	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_f99e0333db5448318aa6e3b54242cd81	fact.received	git	2026-11-19T09:52:53.706Z	2026-11-19T09:52:53.714Z	git/commit:9219edecc51b6f78d82c82e1efc6ffff97e89fe7	["9219edecc51b6f78d82c82e1efc6ffff97e89fe7","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.714Z
evt_294fe1e7f703454fbabe20cf26f55853	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_5f56aec5987b46a5b5dfa488075640b8	fact.received	git	2026-11-19T09:52:53.725Z	2026-11-19T09:52:53.734Z	git/commit:cc877aa84befa9c5b0f26e037e7d5ba0c5d1c774	["cc877aa84befa9c5b0f26e037e7d5ba0c5d1c774","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.734Z
evt_05a5c17403ef4396afc0f4346178b177	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_ec31631d06de4579bb7e6f803d55d9ed	fact.received	git	2026-11-19T09:52:53.742Z	2026-11-19T09:52:53.750Z	git/commit:5d72c51ce417940fec8b72aa3c7df0eb2a5816c4	["5d72c51ce417940fec8b72aa3c7df0eb2a5816c4","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.750Z
evt_1999736845424fa3af38768e23ebdf8d	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_90fe6ca0acdf4252bd0538566430f35b	fact.received	git	2026-11-19T09:52:53.759Z	2026-11-19T09:52:53.767Z	git/commit:09dbb1ed8fc8743f8ef5117f92dc15fbc7c4504a	["09dbb1ed8fc8743f8ef5117f92dc15fbc7c4504a","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.767Z
evt_f2786fab8cac40418e646e9d3236f602	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_4d3f551335a04c52a27f276577f83add	fact.received	git	2026-11-19T09:52:53.775Z	2026-11-19T09:52:53.783Z	git/commit:44473d143d615561244bf4ad2906d9b99695fbf8	["44473d143d615561244bf4ad2906d9b99695fbf8","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.783Z
evt_311594a33742469f9d04dacc0a7dd9c5	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_f5b6aaba0c8643daa6bb2db9894075b2	fact.received	git	2026-11-19T09:52:53.793Z	2026-11-19T09:52:53.801Z	git/commit:1f34addd99af731d7cdcbb885d74bbd1f0e1471d	["1f34addd99af731d7cdcbb885d74bbd1f0e1471d","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.801Z
evt_2bfa7da071874fd39b5ddbf0181fe209	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_0b8df68571494ac5a77efbbd12bb05fe	fact.received	git	2026-11-19T09:52:53.810Z	2026-11-19T09:52:53.818Z	git/commit:0705c4daa79efa7fbc9791535fcd93da9d245050	["0705c4daa79efa7fbc9791535fcd93da9d245050","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.818Z
evt_7a04f35ac7214f29acebd2f0135f4c79	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_e9e0e39e94aa4841b1edf2b00094a36d	fact.received	git	2026-11-19T09:52:53.827Z	2026-11-19T09:52:53.836Z	git/commit:b6eea9b886b733cd41b38e325ffe2ee23cfb47f3	["b6eea9b886b733cd41b38e325ffe2ee23cfb47f3","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.836Z
evt_cbcb4520cd6f47dda98c2f8bdc16a155	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_1d55d638ff0e46709d82dca91a249bf4	fact.received	git	2026-11-19T09:52:53.845Z	2026-11-19T09:52:53.852Z	git/commit:43f61cf8dbe1463e888917377276956bf343806d	["43f61cf8dbe1463e888917377276956bf343806d","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.852Z
evt_0bbe50ed4a234766bb69faf77cbf0444	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_3fd881187786445b8f4c7e71e155d5c4	fact.received	git	2026-11-19T09:52:53.861Z	2026-11-19T09:52:53.868Z	git/commit:d555b2b907ce5a33f42a16b64bd02f8925360cc2	["d555b2b907ce5a33f42a16b64bd02f8925360cc2","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.868Z
evt_91cb2230681f4fabae6229d8ca01d3a9	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_3fd0c057a7744d50915c5ada1bafb08e	fact.received	git	2026-11-19T09:52:53.877Z	2026-11-19T09:52:53.885Z	git/commit:ce346c0358daa37d25bb88f3e726b6426dd3dd03	["ce346c0358daa37d25bb88f3e726b6426dd3dd03","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.885Z
evt_bc981afc567b45eb9a97fc5752924960	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_511fa76fa5244573b03f64be671dcfb6	fact.received	git	2026-11-19T09:52:53.894Z	2026-11-19T09:52:53.902Z	git/commit:b3a65b5a192827d488840686e2990253013ef876	["b3a65b5a192827d488840686e2990253013ef876","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.902Z
evt_250f5f3dbf2c4a96b9cf3e866d00cfb1	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_e3424bdc10724f049b4c06cd02d0d08e	fact.received	git	2026-11-19T09:52:53.911Z	2026-11-19T09:52:53.919Z	git/commit:042c887e6eedca411534bed88025cf2a5cf5b09d	["042c887e6eedca411534bed88025cf2a5cf5b09d","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.919Z
evt_3f6e6d7b2905454cbcd39cc2b3c99443	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_61740f9497c448b99654033928a03fde	fact.received	git	2026-11-19T09:52:53.927Z	2026-11-19T09:52:53.935Z	git/commit:df4c082ca859b1d3f151e0486f339be98ab639bb	["df4c082ca859b1d3f151e0486f339be98ab639bb","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.935Z
evt_3b79daf3f2d74958b1eaef18d862716b	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_8259de47623f444cbc8f0089d5726a6c	fact.received	git	2026-11-19T09:52:53.944Z	2026-11-19T09:52:53.951Z	git/commit:ed392acc348437103b2607ef97159e58e966ab56	["ed392acc348437103b2607ef97159e58e966ab56","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.951Z
evt_04d08c8d823a4ed5a24d441f4631c2df	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_4f08487b55f4487a88a50700df4c29cd	fact.received	git	2026-11-19T09:52:53.960Z	2026-11-19T09:52:53.970Z	git/commit:1e6fa4970615aa21ad320efe3c9ad0a3308dd568	["1e6fa4970615aa21ad320efe3c9ad0a3308dd568","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.970Z
evt_092c4941e9934a8bbf3c57368c66fc3a	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_69f4c1b647534625a4ce2eec57783014	fact.received	git	2026-11-19T09:52:53.979Z	2026-11-19T09:52:53.987Z	git/commit:ea807e192c620a04cbb0dfcbef5f534780949250	["ea807e192c620a04cbb0dfcbef5f534780949250","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:53.987Z
evt_b35d4dcd83504eb8841ccc7f55216dcc	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_76d7ea971f4249feaa82238602c4cb71	fact.received	git	2026-11-19T09:52:53.996Z	2026-11-19T09:52:54.004Z	git/commit:aad5fa711c8649e5b6993b07712e41da7cc8e3b0	["aad5fa711c8649e5b6993b07712e41da7cc8e3b0","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.004Z
evt_3e9d9589fed1437ea57e8c9f52acb87f	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_500365cc692948bc945522fd3444eedd	fact.received	git	2026-11-19T09:52:54.013Z	2026-11-19T09:52:54.021Z	git/commit:da5c52e323b0415070c84b348149a81b2cfca826	["da5c52e323b0415070c84b348149a81b2cfca826","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.021Z
evt_6acd0b11b0024035bc1bd9a3294f2e05	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_79435d2777cd4a87b1657ca761588358	fact.received	git	2026-11-19T09:52:54.030Z	2026-11-19T09:52:54.038Z	git/commit:f7ca015ab55cb6a5d6e5dff3ac2c6c260b4ef769	["f7ca015ab55cb6a5d6e5dff3ac2c6c260b4ef769","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.038Z
evt_eb71c853a64441da8a831b532e0f88f9	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_55d6fa1053344b03840f73f835baadd2	fact.received	git	2026-11-19T09:52:54.047Z	2026-11-19T09:52:54.057Z	git/commit:457db0aab75e6d9511e08ad4afad6d309e9f5654	["457db0aab75e6d9511e08ad4afad6d309e9f5654","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.057Z
evt_dc2e6b5adad6445b972dabd6dd3e6350	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_5a0938d30a5b48eb8fac4c8531a22bc4	fact.received	git	2026-11-19T09:52:54.069Z	2026-11-19T09:52:54.080Z	git/commit:b50758a0b00ed3ce6a48200876e43f10a47c9c57	["b50758a0b00ed3ce6a48200876e43f10a47c9c57","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.080Z
evt_d15a141fbcef4c35adf78bbe09ececd2	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_b3664f77bd434b54b061adf47e48924e	fact.received	git	2026-11-19T09:52:54.096Z	2026-11-19T09:52:54.109Z	git/commit:20e04a911cae3b1b631e678109fb9d3f1ff54ac0	["20e04a911cae3b1b631e678109fb9d3f1ff54ac0","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.109Z
evt_7a5d413880fd4d87a801eee3bfc868f3	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_536a8fead0e343a28712483d415f269c	fact.received	git	2026-11-19T09:52:54.121Z	2026-11-19T09:52:54.134Z	git/commit:e614e25e168bd17a45f70c6f21b71d6fa14d4a12	["e614e25e168bd17a45f70c6f21b71d6fa14d4a12","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.134Z
evt_80887c74afe3463abc8abd69cb303f5f	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_c60e3ab3414c48428d1bdc5d7743ff22	fact.received	git	2026-11-19T09:52:54.146Z	2026-11-19T09:52:54.156Z	git/commit:0fbfbe89d025ac509d7c982d801c383b8cd34d90	["0fbfbe89d025ac509d7c982d801c383b8cd34d90","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.156Z
evt_0e2fc7767f0344f48eaa3860025f6602	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_6e4a4ce8c0d843bca89cd318282ea4e1	fact.received	git	2026-11-19T09:52:54.172Z	2026-11-19T09:52:54.183Z	git/commit:275ebd543ef344e1f19b199d52c58a640ca61892	["275ebd543ef344e1f19b199d52c58a640ca61892","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.183Z
evt_e93e66ad04cb447aa742cc1663720c85	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_af2137bbaad644529224e9e493498652	fact.received	git	2026-11-19T09:52:54.193Z	2026-11-19T09:52:54.205Z	git/commit:d4dbefa5ede2747c39e602120c2741469130ab3e	["d4dbefa5ede2747c39e602120c2741469130ab3e","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.205Z
evt_02c41b98ee484548a8c6734247a9629f	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_36de321a4a7f4af38d6468948b74f088	fact.received	git	2026-11-19T09:52:54.218Z	2026-11-19T09:52:54.227Z	git/commit:1fc80b5675915db6cc16da599a13330049fd8be6	["1fc80b5675915db6cc16da599a13330049fd8be6","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.227Z
evt_fa155803e325411bab9ae5afc78164e1	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_d7e5362d1a6049d59dd0dd22e99202bb	fact.received	git	2026-11-19T09:52:54.243Z	2026-11-19T09:52:54.254Z	git/commit:7ef12a79977d98ffbdc6c73ef7fb4c7ca4c40271	["7ef12a79977d98ffbdc6c73ef7fb4c7ca4c40271","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.254Z
evt_3a574d466da0453c876bb07abfb4e79a	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_4325d980bf114a709f383371701d2319	fact.received	git	2026-11-19T09:52:54.266Z	2026-11-19T09:52:54.278Z	git/commit:8e4f0ca0da7479bde62c3a7c438e526152a551ba	["8e4f0ca0da7479bde62c3a7c438e526152a551ba","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.278Z
evt_5db7e27f003f40e598f8cd5de11e11ab	prj_cbc7f98fa1aa4512940854c7c8056e9a	external_fact	fact_e0ea0be3c9764f0f8ff4d60d52c2c340	fact.received	git	2026-11-19T09:52:54.287Z	2026-11-19T09:52:54.296Z	git/commit:e2ca9100db605053913b6f9c0941a5d75b90afb3	["e2ca9100db605053913b6f9c0941a5d75b90afb3","repo_4995e4ee14434cdf916a4524eb760ad2"]	2026-11-19T09:52:54.296Z
evt_5662a46fcd454b8d9dc2391d8452a111	prj_cbc7f98fa1aa4512940854c7c8056e9a	project_repository	repo_4995e4ee14434cdf916a4524eb760ad2	repository.synced	git	2026-11-19T09:52:54.305Z	2026-11-19T09:52:54.312Z	master: +50 / 已存在 0	["d3a9cb1db3d5010c002e31bd39e8cdcda2bc7e8f","file://D:/dev/SuperAgentPlusCloud"]	2026-11-19T09:52:54.312Z
evt_ae29e981ab4e4f0893c3e02e923da525	prj_cbc7f98fa1aa4512940854c7c8056e9a	diagram	dia_83002afbd6f04bd08f864bb7da4f4237	diagram.created	演示	2026-11-19T11:48:00.148Z	2026-11-19T11:48:00.157Z	创建流程图：需求到交付	[]	2026-11-19T11:48:00.157Z
evt_5b20e3b9096e4037b945ecc57c1c270d	prj_cbc7f98fa1aa4512940854c7c8056e9a	diagram	dia_95e004b7733849afb55c2fc434527f2b	diagram.created	演示	2026-11-19T11:48:00.170Z	2026-11-19T11:48:00.189Z	创建流程图：影响评估	["dia_83002afbd6f04bd08f864bb7da4f4237","n2"]	2026-11-19T11:48:00.189Z
evt_a6138b0fa0b040f8bb2d789488de5dbc	prj_cbc7f98fa1aa4512940854c7c8056e9a	diagram	dia_c550eccda41248fe89a1985a3d585e75	diagram.created	演示	2026-11-19T11:48:00.200Z	2026-11-19T11:48:00.220Z	创建流程图：评审	["dia_83002afbd6f04bd08f864bb7da4f4237","n7"]	2026-11-19T11:48:00.220Z
evt_16fe11bec60145fea08b40c423de884e	prj_cbc7f98fa1aa4512940854c7c8056e9a	question	qst_d3448daf63d5421390beb2dba1e51b45	question.created	验收	2026-12-01T06:49:03.884Z	2026-12-01T06:49:03.914Z	历史数据导出是否保留同步接口？	[]	2026-12-01T06:49:03.914Z
evt_bca2b2cb64bf46858232d9b8ea3bd202	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_fee51cc667c145d083ab6b9f958cdaf4	task.created	验收	2026-12-01T06:49:03.955Z	2026-12-01T06:49:03.963Z	确认导出策略	["req_9ef67e6ca2594673b370aec02df492e6"]	2026-12-01T06:49:03.963Z
evt_4c52fab072534dd78e73542fb48cbd28	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_fee51cc667c145d083ab6b9f958cdaf4	task.updated	验收	2026-12-01T06:49:03.965Z	2026-12-01T06:49:03.965Z	任务拆解后开放	["task_fee51cc667c145d083ab6b9f958cdaf4"]	2026-12-01T06:49:03.965Z
evt_07ac326b66704c4d9c59693cf33454a5	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_fb908fa93cd54e9a8b61401bd9c6ed58	task.created	验收	2026-12-01T08:26:02.098Z	2026-12-01T08:26:02.105Z	验收演示	["req_9ef67e6ca2594673b370aec02df492e6"]	2026-12-01T08:26:02.105Z
evt_cdede24b16c6415099516d82bf59ba0f	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_fb908fa93cd54e9a8b61401bd9c6ed58	task.updated	验收	2026-12-01T08:26:02.105Z	2026-12-01T08:26:02.105Z	任务拆解后开放	["task_fb908fa93cd54e9a8b61401bd9c6ed58"]	2026-12-01T08:26:02.105Z
evt_e1e227c823364b428d7c5bbbdce26f0a	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_fb908fa93cd54e9a8b61401bd9c6ed58	claim.claimed	验收人	2026-12-01T08:26:02.134Z	2026-12-01T08:26:02.135Z	认领任务	["task_fb908fa93cd54e9a8b61401bd9c6ed58","clm_b0796d7e568a4b449c31848879ea89f8"]	2026-12-01T08:26:02.135Z
evt_707d86e193a04287a2e9ca64ac1067fd	prj_cbc7f98fa1aa4512940854c7c8056e9a	submission	sub_a554dc69fc6143c3bd7df99109bb6e0b	submission.created	验收人	2026-12-01T08:26:02.159Z	2026-12-01T08:26:02.167Z	完成	["task_fb908fa93cd54e9a8b61401bd9c6ed58","clm_b0796d7e568a4b449c31848879ea89f8"]	2026-12-01T08:26:02.167Z
evt_5f00d59837a44750864ecb5b735f23cd	prj_cbc7f98fa1aa4512940854c7c8056e9a	review	rev_6f4e45082dae4879b299513d9e585205	review.confirmed	验收评审	2026-12-01T08:26:02.232Z	2026-12-01T08:26:02.240Z	\N	["sub_a554dc69fc6143c3bd7df99109bb6e0b","task_fb908fa93cd54e9a8b61401bd9c6ed58"]	2026-12-01T08:26:02.240Z
evt_2cd98942208f49249c347b3de31c2d72	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_673959f7e87c4a909b7284dccc9e4d29	task.created	验收	2026-12-01T09:00:29.239Z	2026-12-01T09:00:29.248Z	边界演示	["req_9ef67e6ca2594673b370aec02df492e6"]	2026-12-01T09:00:29.248Z
evt_98964b3c4421425ab40ad9a264ef0fd5	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_673959f7e87c4a909b7284dccc9e4d29	task.updated	验收	2026-12-01T09:00:29.248Z	2026-12-01T09:00:29.249Z	任务拆解后开放	["task_673959f7e87c4a909b7284dccc9e4d29"]	2026-12-01T09:00:29.249Z
evt_ed406c483e6544dfb1e784e7890876a0	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_673959f7e87c4a909b7284dccc9e4d29	claim.claimed	验收人	2026-12-01T09:00:29.279Z	2026-12-01T09:00:29.280Z	认领任务	["task_673959f7e87c4a909b7284dccc9e4d29","clm_262c1377efb440e8971d416ae916d151"]	2026-12-01T09:00:29.280Z
evt_0a279725e9b4421aa1919f6949cf59f2	prj_cbc7f98fa1aa4512940854c7c8056e9a	submission	sub_bfaf435d397d41afb3a8620256909eba	submission.created	验收人	2026-12-01T09:00:29.306Z	2026-12-01T09:00:29.313Z	改了点东西	["task_673959f7e87c4a909b7284dccc9e4d29","clm_262c1377efb440e8971d416ae916d151"]	2026-12-01T09:00:29.313Z
evt_4c3f7b69d728412d954cf36606557848	prj_cbc7f98fa1aa4512940854c7c8056e9a	question	qst_26ceae1068ac4cdd96b2cc6a24e110df	question.created	\N	2026-12-01T11:31:08.899Z	2026-12-01T11:31:08.916Z	预警要不要通用化？	[]	2026-12-01T11:31:08.916Z
evt_2d03a8d45ecd459eaff3baca823b0e84	prj_cbc7f98fa1aa4512940854c7c8056e9a	question	qst_26ceae1068ac4cdd96b2cc6a24e110df	question.commented	bob	2026-12-01T11:31:08.935Z	2026-12-01T11:31:08.958Z	先做雨量，其他看着来	["qcm_1d79e29437754b468a3e0ce7e17b7e4c"]	2026-12-01T11:31:08.958Z
evt_10957e36decd4bc38e2bd675e421ee54	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_c1224e7157924af3a599be112ff81885	requirement.submitted	验收	2026-12-01T11:31:08.975Z	2026-12-01T11:31:08.987Z	\N	[]	2026-12-01T11:31:08.987Z
evt_503d1bd7088241068c0a006013c9c270	prj_cbc7f98fa1aa4512940854c7c8056e9a	judgment_point	jdg_a1652b0b534b4e0aac0aebe2a7a8991e	judgment.added	\N	2026-12-01T11:31:09.035Z	2026-12-01T11:31:09.037Z	预警应通用化	["req_c1224e7157924af3a599be112ff81885"]	2026-12-01T11:31:09.037Z
evt_d574a3efc59044fdb4421447f9b46eaf	prj_cbc7f98fa1aa4512940854c7c8056e9a	judgment_point	jdg_96d6dcb783684b6da0bf2336163f50c8	judgment.added	\N	2026-12-01T11:31:09.038Z	2026-12-01T11:31:09.038Z	先做雨量	["req_c1224e7157924af3a599be112ff81885"]	2026-12-01T11:31:09.038Z
evt_15ab6ee71a964048bf9fdb695387c3d4	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_3008bed803c945f8a8d37f3f8b27acf7	requirement.submitted	验收	2026-12-01T11:31:15.904Z	2026-12-01T11:31:15.917Z	\N	[]	2026-12-01T11:31:15.917Z
evt_0d837aaf787d48c6a2fc639a3fa1f9de	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_7e7aa6cec48f47349aee9ed0764fb23e	requirement.submitted	验收	2026-12-01T11:31:23.653Z	2026-12-01T11:31:23.665Z	\N	[]	2026-12-01T11:31:23.665Z
evt_994c86b613484561b49a68848aa215e4	prj_cbc7f98fa1aa4512940854c7c8056e9a	judgment_point	jdg_fb020a17e93f4cd79cd17a645fbc26a3	judgment.added	\N	2026-12-01T11:31:23.702Z	2026-12-01T11:31:23.704Z	预警应通用化	["req_7e7aa6cec48f47349aee9ed0764fb23e"]	2026-12-01T11:31:23.704Z
evt_b396d29da2bf4e27b68db329d322d6dd	prj_cbc7f98fa1aa4512940854c7c8056e9a	judgment_point	jdg_ad10757cf20a4f06922e3540baf2c33a	judgment.added	\N	2026-12-01T11:31:23.704Z	2026-12-01T11:31:23.704Z	先做雨量	["req_7e7aa6cec48f47349aee9ed0764fb23e"]	2026-12-01T11:31:23.704Z
evt_03811096d6564a8e9c2470e9686fd9e4	prj_cbc7f98fa1aa4512940854c7c8056e9a	judgment_point	jdg_fb020a17e93f4cd79cd17a645fbc26a3	judgment.judged	验收	2026-12-01T11:31:23.729Z	2026-12-01T11:31:23.747Z	会议决定	["req_7e7aa6cec48f47349aee9ed0764fb23e"]	2026-12-01T11:31:23.747Z
evt_a38068260449483a803647a4eebc99ae	prj_cbc7f98fa1aa4512940854c7c8056e9a	judgment_point	jdg_ad10757cf20a4f06922e3540baf2c33a	judgment.judged	验收	2026-12-01T11:31:23.770Z	2026-12-01T11:31:23.783Z	会议决定	["req_7e7aa6cec48f47349aee9ed0764fb23e"]	2026-12-01T11:31:23.783Z
evt_87fc2ca8fcd646d687ea86ca89beba81	prj_cbc7f98fa1aa4512940854c7c8056e9a	requirement	req_7e7aa6cec48f47349aee9ed0764fb23e	requirement.updated	验收	2026-12-01T11:31:23.833Z	2026-12-01T11:31:23.833Z	x	["req_7e7aa6cec48f47349aee9ed0764fb23e"]	2026-12-01T11:31:23.833Z
evt_1dc4a43075ad4192aef6269ffa3e7395	prj_cbc7f98fa1aa4512940854c7c8056e9a	decision	dec_599b103a57c344b1abd8e1ecdd99a310	decision.confirmed	验收	2026-12-01T11:31:23.805Z	2026-12-01T11:31:23.846Z	x	["req_7e7aa6cec48f47349aee9ed0764fb23e"]	2026-12-01T11:31:23.846Z
evt_2c290a8ab805438ca251bbb2335afb35	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_fb908fa93cd54e9a8b61401bd9c6ed58	claim.expired	验收人	2026-12-22T10:26:45.692Z	2026-12-22T10:26:45.784Z	lease_expired	["clm_b0796d7e568a4b449c31848879ea89f8"]	2026-12-22T10:26:45.784Z
evt_24f9e17cbf904e4e892d56e131d77d64	prj_cbc7f98fa1aa4512940854c7c8056e9a	task	task_673959f7e87c4a909b7284dccc9e4d29	claim.expired	验收人	2026-12-22T10:26:45.813Z	2026-12-22T10:26:45.815Z	lease_expired	["clm_262c1377efb440e8971d416ae916d151"]	2026-12-22T10:26:45.815Z
evt_c8fa4fa870a04130a921f442e097b7b9	prj_self_superagentpluscloud	requirement	req_fdc99e657999480189e955fddb31f354	requirement.submitted	act_self_owner	2026-12-22T10:34:14.434Z	2026-12-22T10:34:14.448Z	\N	[]	2026-12-22T10:34:14.448Z
evt_264866adf8064d0ab5ae65d3ce404ef0	prj_self_superagentpluscloud	requirement	req_fdc99e657999480189e955fddb31f354	requirement.updated	act_self_owner	2026-12-22T10:34:14.485Z	2026-12-22T10:34:14.485Z	评估完成：accept	["req_fdc99e657999480189e955fddb31f354"]	2026-12-22T10:34:14.485Z
evt_e93b358f1d9747c7a9a05d246ea51203	prj_self_superagentpluscloud	assessment	asm_747d56cd393a4d23bc8a48e00de9afe0	assessment.created	act_self_owner	2026-12-22T10:34:14.459Z	2026-12-22T10:34:14.505Z	项目自身演进	["req_fdc99e657999480189e955fddb31f354"]	2026-12-22T10:34:14.505Z
evt_aeabb15db20d49f8a4f23d5ed46f6d33	prj_self_superagentpluscloud	task	task_dd4b1cd23a6e4f7f91d28663b8559996	task.created	act_self_owner	2026-12-22T10:34:14.527Z	2026-12-22T10:34:14.546Z	立项：明确 20 人团队、4 项目并发、多仓库、内网自用	["req_fdc99e657999480189e955fddb31f354"]	2026-12-22T10:34:14.546Z
evt_2f587176e8f24a9292200185de9d06e1	prj_self_superagentpluscloud	task	task_dd4b1cd23a6e4f7f91d28663b8559996	task.updated	act_self_owner	2026-12-22T10:34:14.570Z	2026-12-22T10:34:14.590Z	需求确认，开始开发	["task_dd4b1cd23a6e4f7f91d28663b8559996"]	2026-12-22T10:34:14.590Z
evt_cbb5ef478ac84a7598f3de1a31659bda	prj_self_superagentpluscloud	task	task_dd4b1cd23a6e4f7f91d28663b8559996	claim.claimed	act_self_dev	2026-12-22T10:34:14.618Z	2026-12-22T10:34:14.619Z	认领任务	["task_dd4b1cd23a6e4f7f91d28663b8559996","clm_ef2ab6220d6246848416242b5a75014f"]	2026-12-22T10:34:14.619Z
evt_a770c3960a9245dcacbb1ec149016c3e	prj_self_superagentpluscloud	submission	sub_8084954bad494bec8e29c8a66070f1c0	submission.created	act_self_dev	2026-12-22T10:34:14.642Z	2026-12-22T10:34:14.647Z	docs: 推荐核心概念重做，明确现状/要做/不要做	["task_dd4b1cd23a6e4f7f91d28663b8559996","clm_ef2ab6220d6246848416242b5a75014f"]	2026-12-22T10:34:14.647Z
evt_1ce31c72b8354e6dbe568d65cb13e764	prj_self_superagentpluscloud	requirement	req_146700d9ab7a4627ace3389374a67ed0	requirement.submitted	act_self_owner	2026-12-22T10:34:24.495Z	2026-12-22T10:34:24.537Z	\N	[]	2026-12-22T10:34:24.537Z
evt_88f42f5a0b36493e92a64248dd84a399	prj_self_superagentpluscloud	requirement	req_146700d9ab7a4627ace3389374a67ed0	requirement.updated	act_self_owner	2026-12-22T10:34:24.660Z	2026-12-22T10:34:24.660Z	评估完成：accept	["req_146700d9ab7a4627ace3389374a67ed0"]	2026-12-22T10:34:24.660Z
evt_c9e53eca63fb4adb9f1681bca22a42c4	prj_self_superagentpluscloud	assessment	asm_7d57a724a51b45ee9ea56ce098c84d94	assessment.created	act_self_owner	2026-12-22T10:34:24.579Z	2026-12-22T10:34:24.706Z	项目自身演进	["req_146700d9ab7a4627ace3389374a67ed0"]	2026-12-22T10:34:24.706Z
evt_b5c88c79ffa24a22aecbad5bd7c0105e	prj_self_superagentpluscloud	task	task_0195fa9782134060aeadf6cdbdeb0797	task.created	act_self_owner	2026-12-22T10:34:24.737Z	2026-12-22T10:34:24.759Z	需求：需求类型从 6 种简化到 3 种，评估字段改为可选	["req_146700d9ab7a4627ace3389374a67ed0"]	2026-12-22T10:34:24.759Z
evt_7e60e91a0ea74d9eb2bd76af03205dcb	prj_self_superagentpluscloud	task	task_0195fa9782134060aeadf6cdbdeb0797	task.updated	act_self_owner	2026-12-22T10:34:24.785Z	2026-12-22T10:34:24.808Z	需求确认，开始开发	["task_0195fa9782134060aeadf6cdbdeb0797"]	2026-12-22T10:34:24.808Z
evt_112d759661d345daa4b89324a5cb3023	prj_self_superagentpluscloud	task	task_0195fa9782134060aeadf6cdbdeb0797	claim.claimed	act_self_dev	2026-12-22T10:34:24.867Z	2026-12-22T10:34:24.871Z	认领任务	["task_0195fa9782134060aeadf6cdbdeb0797","clm_d56869257d824caa8eda5d120b8f6e6d"]	2026-12-22T10:34:24.871Z
evt_a076744ab0bc4295af1f83e7ef917afc	prj_self_superagentpluscloud	submission	sub_941d71fcad494aa7873617092b707e23	submission.created	act_self_dev	2026-12-22T10:34:24.915Z	2026-12-22T10:34:24.932Z	docs: 推荐核心概念重做，明确现状/要做/不要做	["task_0195fa9782134060aeadf6cdbdeb0797","clm_d56869257d824caa8eda5d120b8f6e6d"]	2026-12-22T10:34:24.932Z
evt_148641e5e16a489cae9e389912fbab5e	prj_self_superagentpluscloud	review	rev_76df786134494ce29cf0d5b33f6c26ed	review.confirmed	act_self_reviewer	2026-12-22T10:34:24.955Z	2026-12-22T10:34:24.960Z	\N	["sub_941d71fcad494aa7873617092b707e23","task_0195fa9782134060aeadf6cdbdeb0797"]	2026-12-22T10:34:24.960Z
evt_a21ebec39d9940ed9e4de4660979326b	prj_self_superagentpluscloud	requirement	req_5d2b9f4b0e7b4df9a4258fa1012151ed	requirement.submitted	act_self_owner	2026-12-22T10:34:24.975Z	2026-12-22T10:34:24.988Z	\N	[]	2026-12-22T10:34:24.988Z
evt_6d23817d7e1741f38368379bab7f4349	prj_self_superagentpluscloud	requirement	req_5d2b9f4b0e7b4df9a4258fa1012151ed	requirement.updated	act_self_owner	2026-12-22T10:34:25.025Z	2026-12-22T10:34:25.025Z	评估完成：accept	["req_5d2b9f4b0e7b4df9a4258fa1012151ed"]	2026-12-22T10:34:25.025Z
evt_5036faef894f4e8f98144b3a8d244e8c	prj_self_superagentpluscloud	assessment	asm_8fbd0667e8d941c891bd24fad9caa798	assessment.created	act_self_owner	2026-12-22T10:34:25.000Z	2026-12-22T10:34:25.039Z	项目自身演进	["req_5d2b9f4b0e7b4df9a4258fa1012151ed"]	2026-12-22T10:34:25.039Z
evt_81f1957ef72a4c97a4cf46e8390817d7	prj_self_superagentpluscloud	task	task_ad7c4ac53cd54d8a9a3f1f83e153306a	task.created	act_self_owner	2026-12-22T10:34:25.054Z	2026-12-22T10:34:25.066Z	设计：平台三模块划分与 9 能力模型	["req_5d2b9f4b0e7b4df9a4258fa1012151ed"]	2026-12-22T10:34:25.066Z
evt_205af7567b754f69b7595fe5569adcfc	prj_self_superagentpluscloud	task	task_ad7c4ac53cd54d8a9a3f1f83e153306a	task.updated	act_self_owner	2026-12-22T10:34:25.082Z	2026-12-22T10:34:25.096Z	需求确认，开始开发	["task_ad7c4ac53cd54d8a9a3f1f83e153306a"]	2026-12-22T10:34:25.096Z
evt_5fb846d64e16437fb7f34da02b738499	prj_self_superagentpluscloud	task	task_ad7c4ac53cd54d8a9a3f1f83e153306a	claim.claimed	act_self_dev	2026-12-22T10:34:25.115Z	2026-12-22T10:34:25.115Z	认领任务	["task_ad7c4ac53cd54d8a9a3f1f83e153306a","clm_abf5841df9b94da29798bd8e3f78ed5c"]	2026-12-22T10:34:25.115Z
evt_537c02fa1b4f4173b7b15aff080057a6	prj_self_superagentpluscloud	submission	sub_78b1f33a73cc4ca79e0b3047a6d08f32	submission.created	act_self_dev	2026-12-22T10:34:25.124Z	2026-12-22T10:34:25.126Z	docs: 需求=任务、不记工时、阶段不硬卡	["task_ad7c4ac53cd54d8a9a3f1f83e153306a","clm_abf5841df9b94da29798bd8e3f78ed5c"]	2026-12-22T10:34:25.126Z
evt_06afa99feab447168c0085d4a87beaeb	prj_self_superagentpluscloud	review	rev_d5eba74984d2448c8aaa88872aee8597	review.confirmed	act_self_reviewer	2026-12-22T10:34:25.136Z	2026-12-22T10:34:25.137Z	\N	["sub_78b1f33a73cc4ca79e0b3047a6d08f32","task_ad7c4ac53cd54d8a9a3f1f83e153306a"]	2026-12-22T10:34:25.137Z
evt_ea0537aa08c34d03a47a5127f21ed6b7	prj_self_superagentpluscloud	requirement	req_094f96a44f15409f9a2f94cba95b354f	requirement.submitted	act_self_owner	2026-12-22T10:34:25.145Z	2026-12-22T10:34:25.153Z	\N	[]	2026-12-22T10:34:25.153Z
evt_87eba4b1e68f43179060ad37a8474ba5	prj_self_superagentpluscloud	requirement	req_094f96a44f15409f9a2f94cba95b354f	requirement.updated	act_self_owner	2026-12-22T10:34:25.178Z	2026-12-22T10:34:25.178Z	评估完成：accept	["req_094f96a44f15409f9a2f94cba95b354f"]	2026-12-22T10:34:25.178Z
evt_2ca4e1a96bbd44bab78009eddd7fb0cd	prj_self_superagentpluscloud	assessment	asm_7c4ee625ca2e4727bd382b5312a56ecb	assessment.created	act_self_owner	2026-12-22T10:34:25.162Z	2026-12-22T10:34:25.187Z	项目自身演进	["req_094f96a44f15409f9a2f94cba95b354f"]	2026-12-22T10:34:25.187Z
evt_ab1afa6ec8ba4686807f047e41a0c93e	prj_self_superagentpluscloud	task	task_c181e44a9d36428580e7a95a1c177d56	task.created	act_self_owner	2026-12-22T10:34:25.196Z	2026-12-22T10:34:25.208Z	开发：记忆分层从 7 层扩展到 9 层，新增领域知识与项目经验	["req_094f96a44f15409f9a2f94cba95b354f"]	2026-12-22T10:34:25.208Z
evt_b698309449904697b33b7514014cbb92	prj_self_superagentpluscloud	task	task_c181e44a9d36428580e7a95a1c177d56	task.updated	act_self_owner	2026-12-22T10:34:25.221Z	2026-12-22T10:34:25.229Z	需求确认，开始开发	["task_c181e44a9d36428580e7a95a1c177d56"]	2026-12-22T10:34:25.229Z
evt_c0631bc43259489abd709ac6d4e72c74	prj_self_superagentpluscloud	task	task_c181e44a9d36428580e7a95a1c177d56	claim.claimed	act_self_dev	2026-12-22T10:34:25.242Z	2026-12-22T10:34:25.243Z	认领任务	["task_c181e44a9d36428580e7a95a1c177d56","clm_8aa566fc44264e8d8a642c7a82299ab7"]	2026-12-22T10:34:25.243Z
evt_ce0f88aaf3e448a4948b78812fbabc5a	prj_self_superagentpluscloud	submission	sub_9b5a485275474ded8aac4478d590a424	submission.created	act_self_dev	2026-12-22T10:34:25.254Z	2026-12-22T10:34:25.257Z	docs: 多仓库关联 + 工作负载按承接需求数 + 清理假设/待确认	["task_c181e44a9d36428580e7a95a1c177d56","clm_8aa566fc44264e8d8a642c7a82299ab7"]	2026-12-22T10:34:25.257Z
evt_37b5112ac90d4716ab215f89decb2c12	prj_self_superagentpluscloud	review	rev_d71d9624d4e14a94ab135ee3bba05195	review.confirmed	act_self_reviewer	2026-12-22T10:34:25.268Z	2026-12-22T10:34:25.270Z	\N	["sub_9b5a485275474ded8aac4478d590a424","task_c181e44a9d36428580e7a95a1c177d56"]	2026-12-22T10:34:25.270Z
evt_520b38d894db46d383ac21713ef6f828	prj_self_superagentpluscloud	requirement	req_98fb052746294fc4834c7495d9c0c478	requirement.submitted	act_self_owner	2026-12-22T10:34:25.280Z	2026-12-22T10:34:25.289Z	\N	[]	2026-12-22T10:34:25.289Z
evt_7f5b07e75bfd4b3d81c02687a0b3be2a	prj_self_superagentpluscloud	requirement	req_98fb052746294fc4834c7495d9c0c478	requirement.updated	act_self_owner	2026-12-22T10:34:25.325Z	2026-12-22T10:34:25.325Z	评估完成：accept	["req_98fb052746294fc4834c7495d9c0c478"]	2026-12-22T10:34:25.325Z
evt_63ffee70676b478bbd23b1ecc79546a1	prj_self_superagentpluscloud	assessment	asm_0ac030ffd81e49abaf80379dc707054d	assessment.created	act_self_owner	2026-12-22T10:34:25.299Z	2026-12-22T10:34:25.337Z	项目自身演进	["req_98fb052746294fc4834c7495d9c0c478"]	2026-12-22T10:34:25.337Z
evt_0cbb9e5a1fd9459fa0b024d3f4692bd5	prj_self_superagentpluscloud	task	task_50e2eec720374bb49a1949aa79766a61	task.created	act_self_owner	2026-12-22T10:34:25.350Z	2026-12-22T10:34:25.360Z	验收：全量测试、e2e、web build、memory check 全绿	["req_98fb052746294fc4834c7495d9c0c478"]	2026-12-22T10:34:25.360Z
evt_47f88631adc841598588bada8253fc31	prj_self_superagentpluscloud	task	task_50e2eec720374bb49a1949aa79766a61	task.updated	act_self_owner	2026-12-22T10:34:25.370Z	2026-12-22T10:34:25.379Z	需求确认，开始开发	["task_50e2eec720374bb49a1949aa79766a61"]	2026-12-22T10:34:25.379Z
evt_5b2bb807da0e40eeb85bd22645de3a6f	prj_self_superagentpluscloud	task	task_50e2eec720374bb49a1949aa79766a61	claim.claimed	act_self_dev	2026-12-22T10:34:25.390Z	2026-12-22T10:34:25.390Z	认领任务	["task_50e2eec720374bb49a1949aa79766a61","clm_102cc14a56ae4608a3660b3d807815c0"]	2026-12-22T10:34:25.390Z
evt_3f0e9de5f731480485949da03449d4b6	prj_self_superagentpluscloud	submission	sub_c8337f0f1540466cb41bf4bdc24a7448	submission.created	act_self_dev	2026-12-22T10:34:25.400Z	2026-12-22T10:34:25.402Z	docs: 补充落地约束（4 项目并发/多仓库/内网/数据优先）	["task_50e2eec720374bb49a1949aa79766a61","clm_102cc14a56ae4608a3660b3d807815c0"]	2026-12-22T10:34:25.402Z
evt_4fd7a05416cd442eab91a4519b1de70d	prj_self_superagentpluscloud	review	rev_563328d311c84724b345b2697e331043	review.confirmed	act_self_reviewer	2026-12-22T10:34:25.412Z	2026-12-22T10:34:25.413Z	\N	["sub_c8337f0f1540466cb41bf4bdc24a7448","task_50e2eec720374bb49a1949aa79766a61"]	2026-12-22T10:34:25.413Z
evt_4841925b08944a36bc51b0c2cb49cc67	prj_self_superagentpluscloud	requirement	req_463bf1f66a404c71a57936c0a024e692	requirement.submitted	act_self_owner	2026-12-22T10:34:25.422Z	2026-12-22T10:34:25.430Z	\N	[]	2026-12-22T10:34:25.430Z
evt_edda37188d0747b5a7aab2e74614c6dd	prj_self_superagentpluscloud	requirement	req_463bf1f66a404c71a57936c0a024e692	requirement.updated	act_self_owner	2026-12-22T10:34:25.460Z	2026-12-22T10:34:25.460Z	评估完成：accept	["req_463bf1f66a404c71a57936c0a024e692"]	2026-12-22T10:34:25.460Z
evt_220d88a35e5c4dc89f241c19243ba7e0	prj_self_superagentpluscloud	assessment	asm_4af698b271e54142a781c1867d73ba77	assessment.created	act_self_owner	2026-12-22T10:34:25.440Z	2026-12-22T10:34:25.470Z	项目自身演进	["req_463bf1f66a404c71a57936c0a024e692"]	2026-12-22T10:34:25.470Z
evt_99b51e0e408d43fb8a5545915434dbbb	prj_self_superagentpluscloud	task	task_247ec58cb0244a80b4c61a94012d69bb	task.created	act_self_owner	2026-12-22T10:34:25.489Z	2026-12-22T10:34:25.506Z	发布：Docker 多阶段构建，内网单容器部署	["req_463bf1f66a404c71a57936c0a024e692"]	2026-12-22T10:34:25.506Z
evt_00eb0344b9b041008d441e042fa31c96	prj_self_superagentpluscloud	task	task_247ec58cb0244a80b4c61a94012d69bb	task.updated	act_self_owner	2026-12-22T10:34:25.528Z	2026-12-22T10:34:25.547Z	需求确认，开始开发	["task_247ec58cb0244a80b4c61a94012d69bb"]	2026-12-22T10:34:25.547Z
evt_440c59c8c4194d4587878cdd0c596558	prj_self_superagentpluscloud	task	task_247ec58cb0244a80b4c61a94012d69bb	claim.claimed	act_self_dev	2026-12-22T10:34:25.574Z	2026-12-22T10:34:25.575Z	认领任务	["task_247ec58cb0244a80b4c61a94012d69bb","clm_0fa7047d886049089c4cff7d2da7c0df"]	2026-12-22T10:34:25.575Z
evt_dbbe6a7894aa476bbe02dcf4f8d7e619	prj_self_superagentpluscloud	submission	sub_faffcd30cbbf4581a48ab0f8f5a87a42	submission.created	act_self_dev	2026-12-22T10:34:25.596Z	2026-12-22T10:34:25.600Z	docs: 修正定位（20 人团队/尽量不用第三方依赖/AI 辅助人兜底）	["task_247ec58cb0244a80b4c61a94012d69bb","clm_0fa7047d886049089c4cff7d2da7c0df"]	2026-12-22T10:34:25.600Z
evt_31968c9fdb004179bd3deed0500a6ca6	prj_self_superagentpluscloud	review	rev_1c9b0b6e8cc7447cb1678d8fa1d67b78	review.confirmed	act_self_reviewer	2026-12-22T10:34:25.625Z	2026-12-22T10:34:25.630Z	\N	["sub_faffcd30cbbf4581a48ab0f8f5a87a42","task_247ec58cb0244a80b4c61a94012d69bb"]	2026-12-22T10:34:25.630Z
evt_59f1c35701d047e7b17169356d5e1254	prj_self_superagentpluscloud	requirement	req_8d6536a331c449ccb02c9377ab3c960f	requirement.submitted	act_self_owner	2026-12-22T10:34:25.651Z	2026-12-22T10:34:25.670Z	\N	[]	2026-12-22T10:34:25.670Z
evt_280db64583e1487086e319d080914bcd	prj_self_superagentpluscloud	requirement	req_8d6536a331c449ccb02c9377ab3c960f	requirement.updated	act_self_owner	2026-12-22T10:34:25.731Z	2026-12-22T10:34:25.731Z	评估完成：accept	["req_8d6536a331c449ccb02c9377ab3c960f"]	2026-12-22T10:34:25.731Z
evt_7722c945621f420887892c9ea976f564	prj_self_superagentpluscloud	assessment	asm_2d462d2745f5434db0527b3084bd769a	assessment.created	act_self_owner	2026-12-22T10:34:25.693Z	2026-12-22T10:34:25.750Z	项目自身演进	["req_8d6536a331c449ccb02c9377ab3c960f"]	2026-12-22T10:34:25.750Z
evt_337473d200da4d1ab62e683997da46aa	prj_self_superagentpluscloud	task	task_c262dcbb69ec4f24a29dab6703b100e7	task.created	act_self_owner	2026-12-22T10:34:25.770Z	2026-12-22T10:34:25.788Z	运维：多仓库关联与工作负载口径按承接需求数	["req_8d6536a331c449ccb02c9377ab3c960f"]	2026-12-22T10:34:25.788Z
evt_8f3433a36ce345f58c976937cac92c33	prj_self_superagentpluscloud	task	task_c262dcbb69ec4f24a29dab6703b100e7	task.updated	act_self_owner	2026-12-22T10:34:25.810Z	2026-12-22T10:34:25.833Z	需求确认，开始开发	["task_c262dcbb69ec4f24a29dab6703b100e7"]	2026-12-22T10:34:25.833Z
evt_d96fdad36f9f479e87589f95462536ad	prj_self_superagentpluscloud	task	task_c262dcbb69ec4f24a29dab6703b100e7	claim.claimed	act_self_dev	2026-12-22T10:34:25.885Z	2026-12-22T10:34:25.887Z	认领任务	["task_c262dcbb69ec4f24a29dab6703b100e7","clm_e43f1ee19ccc4f5ab79f4ab1f4e9778c"]	2026-12-22T10:34:25.887Z
evt_b1e17f7e508a4d4db6f7332ee140a42c	prj_self_superagentpluscloud	submission	sub_e61b8270be15461189d075cce373436c	submission.created	act_self_dev	2026-12-22T10:34:25.921Z	2026-12-22T10:34:25.931Z	docs: 新增现状诊断与路线图（功能归类 + 问题清单 + Now/Next/Later）	["task_c262dcbb69ec4f24a29dab6703b100e7","clm_e43f1ee19ccc4f5ab79f4ab1f4e9778c"]	2026-12-22T10:34:25.931Z
evt_db66aed8f9d140fbb5a9ff2c08a14df1	prj_self_superagentpluscloud	review	rev_5b0014affcb34ce4af7eb500b94d7148	review.confirmed	act_self_reviewer	2026-12-22T10:34:25.955Z	2026-12-22T10:34:25.957Z	\N	["sub_e61b8270be15461189d075cce373436c","task_c262dcbb69ec4f24a29dab6703b100e7"]	2026-12-22T10:34:25.957Z
evt_b9a1541086e6460cbc6bc75b18b9cdf0	prj_self_superagentpluscloud	requirement	req_0bbbe254343e4acba7b1417d1866c758	requirement.submitted	act_self_owner	2026-12-22T10:34:25.970Z	2026-12-22T10:34:25.982Z	\N	[]	2026-12-22T10:34:25.982Z
evt_0894e9ff399b4b8b9bc45635a4e44742	prj_self_superagentpluscloud	requirement	req_0bbbe254343e4acba7b1417d1866c758	requirement.updated	act_self_owner	2026-12-22T10:34:26.019Z	2026-12-22T10:34:26.019Z	评估完成：accept	["req_0bbbe254343e4acba7b1417d1866c758"]	2026-12-22T10:34:26.019Z
evt_20b7af4047324dddac1935baa61c03b7	prj_self_superagentpluscloud	assessment	asm_4ee56245a07744bd8e3e8d6ea1406155	assessment.created	act_self_owner	2026-12-22T10:34:26.001Z	2026-12-22T10:34:26.027Z	项目自身演进	["req_0bbbe254343e4acba7b1417d1866c758"]	2026-12-22T10:34:26.027Z
evt_33bb1a8d452b495ab8def40a3f28ecec	prj_self_superagentpluscloud	task	task_e273d2db2ed5426a867393710c930e8d	task.created	act_self_owner	2026-12-22T10:34:26.037Z	2026-12-22T10:34:26.045Z	复盘：本项目开发过程作为样例数据落库，页面可见	["req_0bbbe254343e4acba7b1417d1866c758"]	2026-12-22T10:34:26.045Z
evt_e4c7f9d375144ba9925498552865b03e	prj_self_superagentpluscloud	task	task_e273d2db2ed5426a867393710c930e8d	task.updated	act_self_owner	2026-12-22T10:34:26.055Z	2026-12-22T10:34:26.064Z	需求确认，开始开发	["task_e273d2db2ed5426a867393710c930e8d"]	2026-12-22T10:34:26.064Z
evt_b8aa520fcaac41d48fbea73ddcc1d0e1	prj_self_superagentpluscloud	task	task_e273d2db2ed5426a867393710c930e8d	claim.claimed	act_self_dev	2026-12-22T10:34:26.075Z	2026-12-22T10:34:26.076Z	认领任务	["task_e273d2db2ed5426a867393710c930e8d","clm_4ef609ada924476e9cf45d42855e6db5"]	2026-12-22T10:34:26.076Z
evt_263e61e697994023b64e14dbb8c03ffb	prj_self_superagentpluscloud	submission	sub_d9ab965a561947739cfb48fea0de7b48	submission.created	act_self_dev	2026-12-22T10:34:26.086Z	2026-12-22T10:34:26.087Z	docs: 新增模块划分与串联，记录三模块与五个串联机制	["task_e273d2db2ed5426a867393710c930e8d","clm_4ef609ada924476e9cf45d42855e6db5"]	2026-12-22T10:34:26.087Z
evt_271d6890acb94c43805e223055611f83	prj_self_superagentpluscloud	review	rev_2cb1ea304c7b47ef9d4870f21b394ecc	review.confirmed	act_self_reviewer	2026-12-22T10:34:26.098Z	2026-12-22T10:34:26.099Z	\N	["sub_d9ab965a561947739cfb48fea0de7b48","task_e273d2db2ed5426a867393710c930e8d"]	2026-12-22T10:34:26.099Z
evt_21b5d1e6fef04b289301a856611da71f	prj_self_superagentpluscloud	requirement	req_3cd121c967c9488699c435085d963371	requirement.submitted	act_self_owner	2026-12-22T10:34:26.107Z	2026-12-22T10:34:26.115Z	\N	[]	2026-12-22T10:34:26.115Z
evt_712413a344d24760ab2022b127b660d4	prj_self_superagentpluscloud	requirement	req_3cd121c967c9488699c435085d963371	requirement.updated	act_self_owner	2026-12-22T10:34:26.145Z	2026-12-22T10:34:26.145Z	评估完成：accept	["req_3cd121c967c9488699c435085d963371"]	2026-12-22T10:34:26.145Z
evt_8774f94189074c83b98e2e860762ddd9	prj_self_superagentpluscloud	assessment	asm_22270eafab5e432e8fe7c57ceb222e5a	assessment.created	act_self_owner	2026-12-22T10:34:26.126Z	2026-12-22T10:34:26.156Z	项目自身演进	["req_3cd121c967c9488699c435085d963371"]	2026-12-22T10:34:26.156Z
evt_b20660b83d76444fbba12340de577b2d	prj_self_superagentpluscloud	task	task_5131dc1fa7114f358920dc0c88aaf2eb	task.created	act_self_owner	2026-12-22T10:34:26.166Z	2026-12-22T10:34:26.175Z	P0 产品表面：Today/Inbox/搜索/Quick Change	["req_3cd121c967c9488699c435085d963371"]	2026-12-22T10:34:26.175Z
evt_3c9b9c1c5fe5484cb20f5519a8450065	prj_self_superagentpluscloud	task	task_5131dc1fa7114f358920dc0c88aaf2eb	task.updated	act_self_owner	2026-12-22T10:34:26.185Z	2026-12-22T10:34:26.194Z	需求确认，开始开发	["task_5131dc1fa7114f358920dc0c88aaf2eb"]	2026-12-22T10:34:26.194Z
evt_f34e6a8efa6f4f10bd0b457b224b594f	prj_self_superagentpluscloud	task	task_5131dc1fa7114f358920dc0c88aaf2eb	claim.claimed	act_self_dev	2026-12-22T10:34:26.206Z	2026-12-22T10:34:26.206Z	认领任务	["task_5131dc1fa7114f358920dc0c88aaf2eb","clm_1880e5748f4a4826868566074b35e7e7"]	2026-12-22T10:34:26.206Z
evt_2ae82aae6c094904a6da57a5ee235653	prj_self_superagentpluscloud	submission	sub_28d54c763c8a46eea553bc80addb310b	submission.created	act_self_dev	2026-12-22T10:34:26.216Z	2026-12-22T10:34:26.217Z	docs: 归档历史设计到 docs/bak，新增平台 9 能力模型	["task_5131dc1fa7114f358920dc0c88aaf2eb","clm_1880e5748f4a4826868566074b35e7e7"]	2026-12-22T10:34:26.217Z
evt_177da0b1ddd44e76b3ed35b6aa21b195	prj_self_superagentpluscloud	review	rev_70519d511d574283bfdb6b28e6262427	review.confirmed	act_self_reviewer	2026-12-22T10:34:26.227Z	2026-12-22T10:34:26.228Z	\N	["sub_28d54c763c8a46eea553bc80addb310b","task_5131dc1fa7114f358920dc0c88aaf2eb"]	2026-12-22T10:34:26.228Z
evt_c7305d5f7a744d61912be9d905c6be28	prj_self_superagentpluscloud	requirement	req_05c92755900148908c5eeb663a070a6a	requirement.submitted	act_self_owner	2026-12-22T10:34:26.238Z	2026-12-22T10:34:26.250Z	\N	[]	2026-12-22T10:34:26.250Z
evt_a6bd583f572648a7b16bb4c1fcb74ac8	prj_self_superagentpluscloud	requirement	req_05c92755900148908c5eeb663a070a6a	requirement.updated	act_self_owner	2026-12-22T10:34:26.280Z	2026-12-22T10:34:26.280Z	评估完成：accept	["req_05c92755900148908c5eeb663a070a6a"]	2026-12-22T10:34:26.280Z
evt_673ad4805849445cab2ece31696209b7	prj_self_superagentpluscloud	assessment	asm_5589143a86b54ad28d3250983e74ec3c	assessment.created	act_self_owner	2026-12-22T10:34:26.263Z	2026-12-22T10:34:26.290Z	项目自身演进	["req_05c92755900148908c5eeb663a070a6a"]	2026-12-22T10:34:26.290Z
evt_8814a87108ce475ebf69192eb727923f	prj_self_superagentpluscloud	task	task_f9b6f46659ef40d3977cb0a0f3682a9b	task.created	act_self_owner	2026-12-22T10:34:26.302Z	2026-12-22T10:34:26.310Z	P1 评审与记忆：Review Workspace + Memory Panel	["req_05c92755900148908c5eeb663a070a6a"]	2026-12-22T10:34:26.310Z
evt_6d111ab2ab2c4e57b412ff0dbdcf10e4	prj_self_superagentpluscloud	task	task_f9b6f46659ef40d3977cb0a0f3682a9b	task.updated	act_self_owner	2026-12-22T10:34:26.320Z	2026-12-22T10:34:26.331Z	需求确认，开始开发	["task_f9b6f46659ef40d3977cb0a0f3682a9b"]	2026-12-22T10:34:26.331Z
evt_9929787e17eb4fb59423368d8fd187bb	prj_self_superagentpluscloud	task	task_f9b6f46659ef40d3977cb0a0f3682a9b	claim.claimed	act_self_dev	2026-12-22T10:34:26.350Z	2026-12-22T10:34:26.351Z	认领任务	["task_f9b6f46659ef40d3977cb0a0f3682a9b","clm_8b80075199084e8d9bb8ac3848dffa16"]	2026-12-22T10:34:26.351Z
evt_16f17f6576a74aabaf30326d38e0b654	prj_self_superagentpluscloud	submission	sub_eb36070e11e141faa69daa87083a9b7e	submission.created	act_self_dev	2026-12-22T10:34:26.369Z	2026-12-22T10:34:26.372Z	feat: 记忆分层扩展为 9 层，新增领域知识与项目经验层	["task_f9b6f46659ef40d3977cb0a0f3682a9b","clm_8b80075199084e8d9bb8ac3848dffa16"]	2026-12-22T10:34:26.372Z
evt_6dfa2557793146fa8e31e4a44d010acc	prj_self_superagentpluscloud	review	rev_8bcb1159e7224d1cbdfb628f31580c31	review.confirmed	act_self_reviewer	2026-12-22T10:34:26.387Z	2026-12-22T10:34:26.389Z	\N	["sub_eb36070e11e141faa69daa87083a9b7e","task_f9b6f46659ef40d3977cb0a0f3682a9b"]	2026-12-22T10:34:26.389Z
evt_d1816487ebb649bd9a3f2eb65e3369bd	prj_self_superagentpluscloud	requirement	req_f9b1ec3ca4804878ab2c34d4d0caccf7	requirement.submitted	act_self_owner	2026-12-22T10:34:26.400Z	2026-12-22T10:34:26.415Z	\N	[]	2026-12-22T10:34:26.415Z
evt_579a521f4d8c4bd2be4604941451db92	prj_self_superagentpluscloud	requirement	req_f9b1ec3ca4804878ab2c34d4d0caccf7	requirement.updated	act_self_owner	2026-12-22T10:34:26.457Z	2026-12-22T10:34:26.457Z	评估完成：accept	["req_f9b1ec3ca4804878ab2c34d4d0caccf7"]	2026-12-22T10:34:26.457Z
evt_bfaa00965d5e4317ad6f57f678486cbf	prj_self_superagentpluscloud	assessment	asm_ae741158afe541b08750dad8b9031f94	assessment.created	act_self_owner	2026-12-22T10:34:26.431Z	2026-12-22T10:34:26.468Z	项目自身演进	["req_f9b1ec3ca4804878ab2c34d4d0caccf7"]	2026-12-22T10:34:26.468Z
evt_5431763e2d714623a1097482c063e45b	prj_self_superagentpluscloud	task	task_f22b543d65594d0c97705ec24eecfc3a	task.created	act_self_owner	2026-12-22T10:34:26.489Z	2026-12-22T10:34:26.508Z	P2 评审列表与跨项目聚合	["req_f9b1ec3ca4804878ab2c34d4d0caccf7"]	2026-12-22T10:34:26.508Z
evt_97456421e776495c8205f63d579a8125	prj_self_superagentpluscloud	task	task_f22b543d65594d0c97705ec24eecfc3a	task.updated	act_self_owner	2026-12-22T10:34:26.533Z	2026-12-22T10:34:26.555Z	需求确认，开始开发	["task_f22b543d65594d0c97705ec24eecfc3a"]	2026-12-22T10:34:26.555Z
evt_38f9025bb7914e12b9ee8112f6f5221a	prj_self_superagentpluscloud	task	task_f22b543d65594d0c97705ec24eecfc3a	claim.claimed	act_self_dev	2026-12-22T10:34:26.588Z	2026-12-22T10:34:26.589Z	认领任务	["task_f22b543d65594d0c97705ec24eecfc3a","clm_497073ceec074f3e86076e4d75fb8c79"]	2026-12-22T10:34:26.589Z
evt_9b00218dae4244c69b4b5b7fa7cb18de	prj_self_superagentpluscloud	submission	sub_4b302a033fe946e28b6c0927b7acb3bc	submission.created	act_self_dev	2026-12-22T10:34:26.620Z	2026-12-22T10:34:26.623Z	docs: 定位改为适用于各类行业信息化，行业背景知识为一等资产	["task_f22b543d65594d0c97705ec24eecfc3a","clm_497073ceec074f3e86076e4d75fb8c79"]	2026-12-22T10:34:26.623Z
evt_4c4a03d1612248dcbc494511e8a0bd42	prj_self_superagentpluscloud	review	rev_c27cf870e1714aee97f69a8708072a99	review.confirmed	act_self_reviewer	2026-12-22T10:34:26.649Z	2026-12-22T10:34:26.653Z	\N	["sub_4b302a033fe946e28b6c0927b7acb3bc","task_f22b543d65594d0c97705ec24eecfc3a"]	2026-12-22T10:34:26.653Z
evt_406a1561abfc44a89c48d9b9f54671f1	prj_self_superagentpluscloud	requirement	req_ec3399cf2da24f77bd0edb84e9dcd9de	requirement.submitted	act_self_owner	2026-12-22T10:34:26.672Z	2026-12-22T10:34:26.702Z	\N	[]	2026-12-22T10:34:26.702Z
evt_56cf32b241c44f0681db691e4fca68cc	prj_self_superagentpluscloud	requirement	req_ec3399cf2da24f77bd0edb84e9dcd9de	requirement.updated	act_self_owner	2026-12-22T10:34:26.759Z	2026-12-22T10:34:26.759Z	评估完成：accept	["req_ec3399cf2da24f77bd0edb84e9dcd9de"]	2026-12-22T10:34:26.759Z
evt_a37cc50e68d34825a05c07adc673b494	prj_self_superagentpluscloud	assessment	asm_1da52e7cf20d4e2b861e935a2f2cec99	assessment.created	act_self_owner	2026-12-22T10:34:26.725Z	2026-12-22T10:34:26.776Z	项目自身演进	["req_ec3399cf2da24f77bd0edb84e9dcd9de"]	2026-12-22T10:34:26.776Z
evt_791f77bb45534f7dbea953e0cd0246c6	prj_self_superagentpluscloud	task	task_e2ffb71e9f7b41e9902b7b5326be41a5	task.created	act_self_owner	2026-12-22T10:34:26.794Z	2026-12-22T10:34:26.813Z	P3 运营化：项目 SLA、全局评审、Agent 控制台	["req_ec3399cf2da24f77bd0edb84e9dcd9de"]	2026-12-22T10:34:26.813Z
evt_374d5231e80143ab894cba2a7d7d4c64	prj_self_superagentpluscloud	task	task_e2ffb71e9f7b41e9902b7b5326be41a5	task.updated	act_self_owner	2026-12-22T10:34:26.835Z	2026-12-22T10:34:26.850Z	需求确认，开始开发	["task_e2ffb71e9f7b41e9902b7b5326be41a5"]	2026-12-22T10:34:26.850Z
evt_7313186d6a8f410fa8423ff6367c40dc	prj_self_superagentpluscloud	task	task_e2ffb71e9f7b41e9902b7b5326be41a5	claim.claimed	act_self_dev	2026-12-22T10:34:26.875Z	2026-12-22T10:34:26.876Z	认领任务	["task_e2ffb71e9f7b41e9902b7b5326be41a5","clm_3975e9048c6c49fbbe628397c9667204"]	2026-12-22T10:34:26.876Z
evt_5e8e82c02da14244af2d3803b736a40c	prj_self_superagentpluscloud	submission	sub_27fb845e2e6d44549f05acf4a9f42349	submission.created	act_self_dev	2026-12-22T10:34:26.895Z	2026-12-22T10:34:26.899Z	docs: 调整定位为小型团队自用全生命周期项目工作台	["task_e2ffb71e9f7b41e9902b7b5326be41a5","clm_3975e9048c6c49fbbe628397c9667204"]	2026-12-22T10:34:26.899Z
evt_f8c4927083f849d2989151dc812a7dc3	prj_self_superagentpluscloud	review	rev_9bbb2598a33e49788d920c338eb954f6	review.confirmed	act_self_reviewer	2026-12-22T10:34:26.918Z	2026-12-22T10:34:26.920Z	\N	["sub_27fb845e2e6d44549f05acf4a9f42349","task_e2ffb71e9f7b41e9902b7b5326be41a5"]	2026-12-22T10:34:26.920Z
evt_f010b65daebd45c59d1cf3ef7c8e9d50	prj_self_superagentpluscloud	requirement	req_ff9dae14373b4df0920fddb96795b4d4	requirement.submitted	act_self_owner	2026-12-22T10:34:26.937Z	2026-12-22T10:34:26.950Z	\N	[]	2026-12-22T10:34:26.950Z
evt_5f7b647a0edb481a887f50e150882557	prj_self_superagentpluscloud	requirement	req_ff9dae14373b4df0920fddb96795b4d4	requirement.updated	act_self_owner	2026-12-22T10:34:26.979Z	2026-12-22T10:34:26.979Z	评估完成：accept	["req_ff9dae14373b4df0920fddb96795b4d4"]	2026-12-22T10:34:26.979Z
evt_11882935ab924b5389a9094c82f0ba86	prj_self_superagentpluscloud	assessment	asm_fbc3f6d298294d2ba649ec7cca967ebd	assessment.created	act_self_owner	2026-12-22T10:34:26.961Z	2026-12-22T10:34:26.988Z	项目自身演进	["req_ff9dae14373b4df0920fddb96795b4d4"]	2026-12-22T10:34:26.988Z
evt_74fa10bb83174deba5fea6440b71045e	prj_self_superagentpluscloud	task	task_0a5e97bffc6f45c5bdc0f929bc201857	task.created	act_self_owner	2026-12-22T10:34:26.997Z	2026-12-22T10:34:27.006Z	P4 团队与部署：成员角色、Docker 部署	["req_ff9dae14373b4df0920fddb96795b4d4"]	2026-12-22T10:34:27.006Z
evt_b28bd91c52bf483c942ca7158386007b	prj_self_superagentpluscloud	task	task_0a5e97bffc6f45c5bdc0f929bc201857	task.updated	act_self_owner	2026-12-22T10:34:27.015Z	2026-12-22T10:34:27.023Z	需求确认，开始开发	["task_0a5e97bffc6f45c5bdc0f929bc201857"]	2026-12-22T10:34:27.023Z
evt_988c2318db9049c0a7c44bb4b17d0a13	prj_self_superagentpluscloud	task	task_0a5e97bffc6f45c5bdc0f929bc201857	claim.claimed	act_self_dev	2026-12-22T10:34:27.034Z	2026-12-22T10:34:27.035Z	认领任务	["task_0a5e97bffc6f45c5bdc0f929bc201857","clm_20ceef6a80b1481cb1e41493a3b7965b"]	2026-12-22T10:34:27.035Z
evt_8513696840544f70bd68d49995d7a85c	prj_self_superagentpluscloud	submission	sub_62b4ddf5a7594b0d931046726989b30f	submission.created	act_self_dev	2026-12-22T10:34:27.044Z	2026-12-22T10:34:27.046Z	docs: 固化项目目标定位为多人协作、全程 AI 参与的全生命周期项目管理平台	["task_0a5e97bffc6f45c5bdc0f929bc201857","clm_20ceef6a80b1481cb1e41493a3b7965b"]	2026-12-22T10:34:27.046Z
evt_49c6c187fa8a4cccb530e1ca53886891	prj_self_superagentpluscloud	review	rev_13abae4aa40a4560a2cd6a4706975c7a	review.confirmed	act_self_reviewer	2026-12-22T10:34:27.056Z	2026-12-22T10:34:27.058Z	\N	["sub_62b4ddf5a7594b0d931046726989b30f","task_0a5e97bffc6f45c5bdc0f929bc201857"]	2026-12-22T10:34:27.058Z
evt_c16066123f084a279788eb166987ca60	prj_self_superagentpluscloud	requirement	req_236e36921c0541efb248c9f8ba3aefae	requirement.submitted	act_self_owner	2026-12-22T10:34:27.067Z	2026-12-22T10:34:27.076Z	\N	[]	2026-12-22T10:34:27.076Z
evt_757eadd96eea4dfcbd2eef36302c6174	prj_self_superagentpluscloud	requirement	req_236e36921c0541efb248c9f8ba3aefae	requirement.updated	act_self_owner	2026-12-22T10:34:27.100Z	2026-12-22T10:34:27.100Z	评估完成：accept	["req_236e36921c0541efb248c9f8ba3aefae"]	2026-12-22T10:34:27.100Z
evt_a04a821eb2ff4f31ac54a61de2a37516	prj_self_superagentpluscloud	assessment	asm_4dc57257e9394d33bd3a86c3ff5842fd	assessment.created	act_self_owner	2026-12-22T10:34:27.086Z	2026-12-22T10:34:27.109Z	项目自身演进	["req_236e36921c0541efb248c9f8ba3aefae"]	2026-12-22T10:34:27.109Z
evt_3eddd761690f429396d7249077b9112e	prj_self_superagentpluscloud	task	task_5eaaf2e36338437ba5fb75d2d27ca83b	task.created	act_self_owner	2026-12-22T10:34:27.117Z	2026-12-22T10:34:27.126Z	P5 反馈闭环：提交/收集/分诊/转需求	["req_236e36921c0541efb248c9f8ba3aefae"]	2026-12-22T10:34:27.126Z
evt_2137a193d4a443d19d05fb8f60bffe19	prj_self_superagentpluscloud	task	task_5eaaf2e36338437ba5fb75d2d27ca83b	task.updated	act_self_owner	2026-12-22T10:34:27.136Z	2026-12-22T10:34:27.144Z	需求确认，开始开发	["task_5eaaf2e36338437ba5fb75d2d27ca83b"]	2026-12-22T10:34:27.144Z
evt_366fe8ff55514d2a9796d60dddeeb1b7	prj_self_superagentpluscloud	task	task_5eaaf2e36338437ba5fb75d2d27ca83b	claim.claimed	act_self_dev	2026-12-22T10:34:27.156Z	2026-12-22T10:34:27.156Z	认领任务	["task_5eaaf2e36338437ba5fb75d2d27ca83b","clm_6d9352e9f4f0454ebb91fc08fb3926a1"]	2026-12-22T10:34:27.156Z
evt_6a44bb3105e041bb87ee99a8a164b614	prj_self_superagentpluscloud	submission	sub_aed9b70250b04d1f82bc34e68638bbfe	submission.created	act_self_dev	2026-12-22T10:34:27.165Z	2026-12-22T10:34:27.167Z	feat: 完成 P12 跨项目负载按角色容量排序	["task_5eaaf2e36338437ba5fb75d2d27ca83b","clm_6d9352e9f4f0454ebb91fc08fb3926a1"]	2026-12-22T10:34:27.167Z
evt_0dadb147b37b4b559fa005a01b00662b	prj_self_superagentpluscloud	review	rev_e15d2fd031cd4aa1ae7b1e36c0cb81f3	review.confirmed	act_self_reviewer	2026-12-22T10:34:27.177Z	2026-12-22T10:34:27.178Z	\N	["sub_aed9b70250b04d1f82bc34e68638bbfe","task_5eaaf2e36338437ba5fb75d2d27ca83b"]	2026-12-22T10:34:27.178Z
evt_99e66b938794446b8eb2cea80a8b6f19	prj_self_superagentpluscloud	requirement	req_ac51539b97874ab0aff035d87679a447	requirement.submitted	act_self_owner	2026-12-22T10:34:27.187Z	2026-12-22T10:34:27.196Z	\N	[]	2026-12-22T10:34:27.196Z
evt_9d8e0adc35fe49c898045bc6278face6	prj_self_superagentpluscloud	requirement	req_ac51539b97874ab0aff035d87679a447	requirement.updated	act_self_owner	2026-12-22T10:34:27.224Z	2026-12-22T10:34:27.224Z	评估完成：accept	["req_ac51539b97874ab0aff035d87679a447"]	2026-12-22T10:34:27.224Z
evt_420f8a2a18474f9eaa1fc2d75bc4fcd1	prj_self_superagentpluscloud	assessment	asm_4314be7a640b40f499ed57e908413674	assessment.created	act_self_owner	2026-12-22T10:34:27.206Z	2026-12-22T10:34:27.233Z	项目自身演进	["req_ac51539b97874ab0aff035d87679a447"]	2026-12-22T10:34:27.233Z
evt_4b8b7a7e1d104a5b8ec1bd1a333adf5f	prj_self_superagentpluscloud	task	task_4443885233ae4c6abe21e20faf2597c8	task.created	act_self_owner	2026-12-22T10:34:27.243Z	2026-12-22T10:34:27.251Z	P6 任务指派：负责人、批量指派、归因建议	["req_ac51539b97874ab0aff035d87679a447"]	2026-12-22T10:34:27.251Z
evt_a2bfcec96c1e4a70826806d9bb1099b4	prj_self_superagentpluscloud	task	task_4443885233ae4c6abe21e20faf2597c8	task.updated	act_self_owner	2026-12-22T10:34:27.261Z	2026-12-22T10:34:27.270Z	需求确认，开始开发	["task_4443885233ae4c6abe21e20faf2597c8"]	2026-12-22T10:34:27.270Z
evt_0152d1aa1e84422e99d292b7bac9f63a	prj_self_superagentpluscloud	task	task_4443885233ae4c6abe21e20faf2597c8	claim.claimed	act_self_dev	2026-12-22T10:34:27.282Z	2026-12-22T10:34:27.282Z	认领任务	["task_4443885233ae4c6abe21e20faf2597c8","clm_4eb7bb7f1b194164942a9ccb5c820926"]	2026-12-22T10:34:27.282Z
evt_b242962052984355a18ff2774eca60bf	prj_self_superagentpluscloud	submission	sub_00abbac080f0486e8b015b0797b76402	submission.created	act_self_dev	2026-12-22T10:34:27.294Z	2026-12-22T10:34:27.296Z	feat: 完成 P11 角色容量列与趋势周/月聚合	["task_4443885233ae4c6abe21e20faf2597c8","clm_4eb7bb7f1b194164942a9ccb5c820926"]	2026-12-22T10:34:27.296Z
evt_fc4ea62153ac491fbd1d868d6292998f	prj_self_superagentpluscloud	review	rev_989943220a8347d3a42fbbdefb42f491	review.confirmed	act_self_reviewer	2026-12-22T10:34:27.307Z	2026-12-22T10:34:27.309Z	\N	["sub_00abbac080f0486e8b015b0797b76402","task_4443885233ae4c6abe21e20faf2597c8"]	2026-12-22T10:34:27.309Z
evt_9e23c27c477247f4bdc49f2a68711ef6	prj_self_superagentpluscloud	requirement	req_d960035acb794a4899de1e636255648c	requirement.submitted	act_self_owner	2026-12-22T10:34:27.318Z	2026-12-22T10:34:27.328Z	\N	[]	2026-12-22T10:34:27.328Z
evt_6b88420ed94c40ccb75c4586e010b7cb	prj_self_superagentpluscloud	requirement	req_d960035acb794a4899de1e636255648c	requirement.updated	act_self_owner	2026-12-22T10:34:27.356Z	2026-12-22T10:34:27.356Z	评估完成：accept	["req_d960035acb794a4899de1e636255648c"]	2026-12-22T10:34:27.356Z
evt_9074f13fb4534502b17426fe3e16874e	prj_self_superagentpluscloud	assessment	asm_c54b77277c544a718ffa88abe3476ddc	assessment.created	act_self_owner	2026-12-22T10:34:27.339Z	2026-12-22T10:34:27.367Z	项目自身演进	["req_d960035acb794a4899de1e636255648c"]	2026-12-22T10:34:27.367Z
evt_6a1a869459984c67a1467368d00e5a90	prj_self_superagentpluscloud	task	task_08fbd33d35724c98838d8363215b2196	task.created	act_self_owner	2026-12-22T10:34:27.377Z	2026-12-22T10:34:27.386Z	P7 工作负载：负载视图、指派 SLA、批量改派	["req_d960035acb794a4899de1e636255648c"]	2026-12-22T10:34:27.386Z
evt_1628e87c989a4ff3b05311bd613e554a	prj_self_superagentpluscloud	task	task_08fbd33d35724c98838d8363215b2196	task.updated	act_self_owner	2026-12-22T10:34:27.396Z	2026-12-22T10:34:27.405Z	需求确认，开始开发	["task_08fbd33d35724c98838d8363215b2196"]	2026-12-22T10:34:27.405Z
evt_3696133c8ad746c391d11c484c62cd1b	prj_self_superagentpluscloud	task	task_08fbd33d35724c98838d8363215b2196	claim.claimed	act_self_dev	2026-12-22T10:34:27.419Z	2026-12-22T10:34:27.419Z	认领任务	["task_08fbd33d35724c98838d8363215b2196","clm_a8934f0309da415381f13da4179ad1db"]	2026-12-22T10:34:27.419Z
evt_cdd0ff97577c41d392ab6af709fca410	prj_self_superagentpluscloud	submission	sub_35b5785dafb742ca89484ba685f9c40b	submission.created	act_self_dev	2026-12-22T10:34:27.432Z	2026-12-22T10:34:27.436Z	feat: 完成 P10 趋势时区本地化与角色容量	["task_08fbd33d35724c98838d8363215b2196","clm_a8934f0309da415381f13da4179ad1db"]	2026-12-22T10:34:27.436Z
evt_abcc54f0fe39463586dea7c46b21d976	prj_self_superagentpluscloud	review	rev_54663325a0c14e7e84eee5c90eafe5cd	review.confirmed	act_self_reviewer	2026-12-22T10:34:27.450Z	2026-12-22T10:34:27.452Z	\N	["sub_35b5785dafb742ca89484ba685f9c40b","task_08fbd33d35724c98838d8363215b2196"]	2026-12-22T10:34:27.452Z
evt_fec34ae96b934d2483521dce5ef7e564	prj_self_superagentpluscloud	requirement	req_e79ae3b43926458c9da8a8d8421a82c1	requirement.submitted	act_self_owner	2026-12-22T10:34:27.460Z	2026-12-22T10:34:27.469Z	\N	[]	2026-12-22T10:34:27.469Z
evt_900922d4ee0f495bb947475790f034a9	prj_self_superagentpluscloud	requirement	req_e79ae3b43926458c9da8a8d8421a82c1	requirement.updated	act_self_owner	2026-12-22T10:34:27.514Z	2026-12-22T10:34:27.514Z	评估完成：accept	["req_e79ae3b43926458c9da8a8d8421a82c1"]	2026-12-22T10:34:27.514Z
evt_a7db4092143346309f1386cfaeff8c26	prj_self_superagentpluscloud	assessment	asm_1784d06fa1e3497ba68f3a2d5695d017	assessment.created	act_self_owner	2026-12-22T10:34:27.481Z	2026-12-22T10:34:27.534Z	项目自身演进	["req_e79ae3b43926458c9da8a8d8421a82c1"]	2026-12-22T10:34:27.534Z
evt_8e780476a7d44f17b6e73cb8810fd0ef	prj_self_superagentpluscloud	task	task_c12193c60d9448efa1e93a1aa3f4580e	task.created	act_self_owner	2026-12-22T10:34:27.555Z	2026-12-22T10:34:27.574Z	P8 容量与趋势：项目容量、7/14/30/90 天趋势、指派分析	["req_e79ae3b43926458c9da8a8d8421a82c1"]	2026-12-22T10:34:27.574Z
evt_d042a4b9184940769973e12d7dee949b	prj_self_superagentpluscloud	task	task_c12193c60d9448efa1e93a1aa3f4580e	task.updated	act_self_owner	2026-12-22T10:34:27.595Z	2026-12-22T10:34:27.613Z	需求确认，开始开发	["task_c12193c60d9448efa1e93a1aa3f4580e"]	2026-12-22T10:34:27.613Z
evt_7fbb333786454e34a6182aee273ed447	prj_self_superagentpluscloud	task	task_c12193c60d9448efa1e93a1aa3f4580e	claim.claimed	act_self_dev	2026-12-22T10:34:27.642Z	2026-12-22T10:34:27.642Z	认领任务	["task_c12193c60d9448efa1e93a1aa3f4580e","clm_4e24c41c15d641efa4caf531933daff7"]	2026-12-22T10:34:27.642Z
evt_278e807ba7c34d76926b8b3d4fdd20f1	prj_self_superagentpluscloud	submission	sub_23b497439c8046ab9adc5828b1d1bf96	submission.created	act_self_dev	2026-12-22T10:34:27.664Z	2026-12-22T10:34:27.668Z	feat: 完成 P9 跨项目负载总览	["task_c12193c60d9448efa1e93a1aa3f4580e","clm_4e24c41c15d641efa4caf531933daff7"]	2026-12-22T10:34:27.668Z
evt_b0e105d10f4444afa1ba0786a4a99e3e	prj_self_superagentpluscloud	review	rev_63875dccba234027803c1e299379d3db	review.confirmed	act_self_reviewer	2026-12-22T10:34:27.694Z	2026-12-22T10:34:27.698Z	\N	["sub_23b497439c8046ab9adc5828b1d1bf96","task_c12193c60d9448efa1e93a1aa3f4580e"]	2026-12-22T10:34:27.698Z
evt_25dea37f8fe84ae79c368dfe053acd1c	prj_self_superagentpluscloud	requirement	req_5cd620b818d24838ac3b3550db5180ed	requirement.submitted	act_self_owner	2026-12-22T10:34:27.716Z	2026-12-22T10:34:27.733Z	\N	[]	2026-12-22T10:34:27.733Z
evt_eca1dffb8ca7453796f5da93e5eaad36	prj_self_superagentpluscloud	requirement	req_5cd620b818d24838ac3b3550db5180ed	requirement.updated	act_self_owner	2026-12-22T10:34:27.791Z	2026-12-22T10:34:27.791Z	评估完成：accept	["req_5cd620b818d24838ac3b3550db5180ed"]	2026-12-22T10:34:27.791Z
evt_ff29b9db0b304399b9551c0ae9781bac	prj_self_superagentpluscloud	assessment	asm_bce84ac0f554495e954a14c44a00b80d	assessment.created	act_self_owner	2026-12-22T10:34:27.755Z	2026-12-22T10:34:27.811Z	项目自身演进	["req_5cd620b818d24838ac3b3550db5180ed"]	2026-12-22T10:34:27.811Z
evt_0e72082f68cb47e18983e73086df3714	prj_self_superagentpluscloud	task	task_7af645c766644f42a1f916ad2e52fb8d	task.created	act_self_owner	2026-12-22T10:34:27.832Z	2026-12-22T10:34:27.849Z	P9 跨项目负载总览	["req_5cd620b818d24838ac3b3550db5180ed"]	2026-12-22T10:34:27.849Z
evt_460498c1d3c345d2a3b547ba186020c6	prj_self_superagentpluscloud	task	task_7af645c766644f42a1f916ad2e52fb8d	task.updated	act_self_owner	2026-12-22T10:34:27.870Z	2026-12-22T10:34:27.888Z	需求确认，开始开发	["task_7af645c766644f42a1f916ad2e52fb8d"]	2026-12-22T10:34:27.888Z
evt_70ce71d7be294610b28653595344013a	prj_self_superagentpluscloud	task	task_7af645c766644f42a1f916ad2e52fb8d	claim.claimed	act_self_dev	2026-12-22T10:34:27.913Z	2026-12-22T10:34:27.914Z	认领任务	["task_7af645c766644f42a1f916ad2e52fb8d","clm_74ffa939d723400281c8547932ce3a1f"]	2026-12-22T10:34:27.914Z
evt_b44b4373f04243998a93b095f4c9749b	prj_self_superagentpluscloud	submission	sub_e8ace905240f431a9ceaa7c3f7118f13	submission.created	act_self_dev	2026-12-22T10:34:27.932Z	2026-12-22T10:34:27.935Z	feat: 完成 P8 容量配置、负载趋势与指派分析	["task_7af645c766644f42a1f916ad2e52fb8d","clm_74ffa939d723400281c8547932ce3a1f"]	2026-12-22T10:34:27.935Z
evt_fdfe86d2808a42198b225162f517223a	prj_self_superagentpluscloud	review	rev_e7456ec8268548ea968a46c6440ea608	review.confirmed	act_self_reviewer	2026-12-22T10:34:27.950Z	2026-12-22T10:34:27.953Z	\N	["sub_e8ace905240f431a9ceaa7c3f7118f13","task_7af645c766644f42a1f916ad2e52fb8d"]	2026-12-22T10:34:27.953Z
evt_45bd2e1d90a147fb98da16a40c200d42	prj_self_superagentpluscloud	requirement	req_04f5161c242f452a94683b1cf8275df6	requirement.submitted	act_self_owner	2026-12-22T10:34:27.962Z	2026-12-22T10:34:27.971Z	\N	[]	2026-12-22T10:34:27.971Z
evt_9bb5483fc38b410282eb47b78d1a284f	prj_self_superagentpluscloud	requirement	req_04f5161c242f452a94683b1cf8275df6	requirement.updated	act_self_owner	2026-12-22T10:34:28.000Z	2026-12-22T10:34:28.000Z	评估完成：accept	["req_04f5161c242f452a94683b1cf8275df6"]	2026-12-22T10:34:28.000Z
evt_0115025a95bc439daf6d26e82231b3d1	prj_self_superagentpluscloud	assessment	asm_805aac698082488193db4dc2a58e564c	assessment.created	act_self_owner	2026-12-22T10:34:27.982Z	2026-12-22T10:34:28.009Z	项目自身演进	["req_04f5161c242f452a94683b1cf8275df6"]	2026-12-22T10:34:28.009Z
evt_6c71a1e85e8e4816999dfc97a23307e2	prj_self_superagentpluscloud	task	task_ff2b7b44daf94000b86d7c7b69654f07	task.created	act_self_owner	2026-12-22T10:34:28.019Z	2026-12-22T10:34:28.027Z	P10 趋势时区本地化与角色容量	["req_04f5161c242f452a94683b1cf8275df6"]	2026-12-22T10:34:28.027Z
evt_869ffea264864b5ab9541a1935640669	prj_self_superagentpluscloud	task	task_ff2b7b44daf94000b86d7c7b69654f07	task.updated	act_self_owner	2026-12-22T10:34:28.038Z	2026-12-22T10:34:28.046Z	需求确认，开始开发	["task_ff2b7b44daf94000b86d7c7b69654f07"]	2026-12-22T10:34:28.046Z
evt_24a0c5ef7d444ad0bc91933cb0834ecc	prj_self_superagentpluscloud	task	task_ff2b7b44daf94000b86d7c7b69654f07	claim.claimed	act_self_dev	2026-12-22T10:34:28.057Z	2026-12-22T10:34:28.058Z	认领任务	["task_ff2b7b44daf94000b86d7c7b69654f07","clm_b5475ff8d82a4dc1a6046b64fe17e9e5"]	2026-12-22T10:34:28.058Z
evt_5b78224d9335470e8746b0f22adfc707	prj_self_superagentpluscloud	submission	sub_b89b865299f4404ca6f94dbe0c43ecc3	submission.created	act_self_dev	2026-12-22T10:34:28.068Z	2026-12-22T10:34:28.069Z	feat: 完成 P0-P7 产品表面、评审记忆、反馈闭环与任务指派	["task_ff2b7b44daf94000b86d7c7b69654f07","clm_b5475ff8d82a4dc1a6046b64fe17e9e5"]	2026-12-22T10:34:28.069Z
evt_36007f21c0db4596b77e9d1694179436	prj_self_superagentpluscloud	review	rev_5456885dd1044e0c898021a3d2f3bec1	review.confirmed	act_self_reviewer	2026-12-22T10:34:28.079Z	2026-12-22T10:34:28.081Z	\N	["sub_b89b865299f4404ca6f94dbe0c43ecc3","task_ff2b7b44daf94000b86d7c7b69654f07"]	2026-12-22T10:34:28.081Z
evt_d848673fbb2a424abe7a1dcfa5d4e485	prj_self_superagentpluscloud	requirement	req_92e07962445a49b698cf64b12196e824	requirement.submitted	act_self_owner	2026-12-22T10:34:28.090Z	2026-12-22T10:34:28.098Z	\N	[]	2026-12-22T10:34:28.098Z
evt_b1812ed079c04bb0a54c13557ec02e94	prj_self_superagentpluscloud	requirement	req_92e07962445a49b698cf64b12196e824	requirement.updated	act_self_owner	2026-12-22T10:34:28.125Z	2026-12-22T10:34:28.125Z	评估完成：accept	["req_92e07962445a49b698cf64b12196e824"]	2026-12-22T10:34:28.125Z
evt_c6be9ced932a459e8d4b710e84ce457c	prj_self_superagentpluscloud	assessment	asm_5fd364ad33264576b293aa086556991c	assessment.created	act_self_owner	2026-12-22T10:34:28.108Z	2026-12-22T10:34:28.136Z	项目自身演进	["req_92e07962445a49b698cf64b12196e824"]	2026-12-22T10:34:28.136Z
evt_fca379ca5aa347d689c3fb648058f9ad	prj_self_superagentpluscloud	task	task_f0b4d3ad1cea468ea5adab8d59b61b26	task.created	act_self_owner	2026-12-22T10:34:28.148Z	2026-12-22T10:34:28.159Z	P11 角色容量列与趋势周/月聚合	["req_92e07962445a49b698cf64b12196e824"]	2026-12-22T10:34:28.159Z
evt_6736e8a0b4444b3395744a4da5877eca	prj_self_superagentpluscloud	task	task_f0b4d3ad1cea468ea5adab8d59b61b26	task.updated	act_self_owner	2026-12-22T10:34:28.169Z	2026-12-22T10:34:28.178Z	需求确认，开始开发	["task_f0b4d3ad1cea468ea5adab8d59b61b26"]	2026-12-22T10:34:28.178Z
evt_69d80fba261f40749a4ba13a98ac4a7f	prj_self_superagentpluscloud	task	task_f0b4d3ad1cea468ea5adab8d59b61b26	claim.claimed	act_self_dev	2026-12-22T10:34:28.189Z	2026-12-22T10:34:28.189Z	认领任务	["task_f0b4d3ad1cea468ea5adab8d59b61b26","clm_2c72b46921a94c42b8d71f6a40eaeacc"]	2026-12-22T10:34:28.189Z
evt_8d60208d08ab435b8a58e94ad1753efa	prj_self_superagentpluscloud	submission	sub_2d8a7604d91143c79b5b71e595f206f4	submission.created	act_self_dev	2026-12-22T10:34:28.200Z	2026-12-22T10:34:28.201Z	refactor: 分层记忆改为 registry 驱动	["task_f0b4d3ad1cea468ea5adab8d59b61b26","clm_2c72b46921a94c42b8d71f6a40eaeacc"]	2026-12-22T10:34:28.201Z
evt_026c49c93c264ca19b9b1726bcc28f4a	prj_1a36171822df45cd845e51349a3802e1	artifact	art_b255563cfeb5416a87dacfefa134f6b8	artifact.created	skby2-api-import	2026-12-23T12:07:45.038Z	2026-12-23T12:07:45.045Z	创建制品：calc_unit_import（calc_unit_import.py） v1	[]	2026-12-23T12:07:45.045Z
evt_ad51e8c9c9494552beb10df72ed6a38a	prj_self_superagentpluscloud	review	rev_d946d94fc9c54a2c98b9f60516e441d6	review.confirmed	act_self_reviewer	2026-12-22T10:34:28.212Z	2026-12-22T10:34:28.214Z	\N	["sub_2d8a7604d91143c79b5b71e595f206f4","task_f0b4d3ad1cea468ea5adab8d59b61b26"]	2026-12-22T10:34:28.214Z
evt_3f24ca9f58bd414ab3c6491df240447e	prj_self_superagentpluscloud	requirement	req_0d4ca59c71454f01afe8928b11150a07	requirement.submitted	act_self_owner	2026-12-22T10:34:28.223Z	2026-12-22T10:34:28.231Z	\N	[]	2026-12-22T10:34:28.231Z
evt_1796844cff30447e956b5d90a23429e9	prj_self_superagentpluscloud	requirement	req_0d4ca59c71454f01afe8928b11150a07	requirement.updated	act_self_owner	2026-12-22T10:34:28.258Z	2026-12-22T10:34:28.258Z	评估完成：accept	["req_0d4ca59c71454f01afe8928b11150a07"]	2026-12-22T10:34:28.258Z
evt_2967f4d13427446a81a48b574a45a726	prj_self_superagentpluscloud	assessment	asm_f4a980ef5bbe488ab4088126f5bc8ff0	assessment.created	act_self_owner	2026-12-22T10:34:28.241Z	2026-12-22T10:34:28.268Z	项目自身演进	["req_0d4ca59c71454f01afe8928b11150a07"]	2026-12-22T10:34:28.268Z
evt_ab834833623549038c7a5f0b97504502	prj_self_superagentpluscloud	task	task_1bc2557a687b4ef48a740c62084b2af0	task.created	act_self_owner	2026-12-22T10:34:28.278Z	2026-12-22T10:34:28.287Z	P12 跨项目负载按角色容量排序	["req_0d4ca59c71454f01afe8928b11150a07"]	2026-12-22T10:34:28.287Z
evt_d5f7504a336a4beca9702fb8648b2dea	prj_self_superagentpluscloud	task	task_1bc2557a687b4ef48a740c62084b2af0	task.updated	act_self_owner	2026-12-22T10:34:28.298Z	2026-12-22T10:34:28.306Z	需求确认，开始开发	["task_1bc2557a687b4ef48a740c62084b2af0"]	2026-12-22T10:34:28.306Z
evt_2739969fe6a94188af5967b60f3d15c9	prj_self_superagentpluscloud	task	task_1bc2557a687b4ef48a740c62084b2af0	claim.claimed	act_self_dev	2026-12-22T10:34:28.321Z	2026-12-22T10:34:28.321Z	认领任务	["task_1bc2557a687b4ef48a740c62084b2af0","clm_2895fe33afb24ababf531ecac52fff9f"]	2026-12-22T10:34:28.321Z
evt_383398866452408891b84c11c1226967	prj_self_superagentpluscloud	submission	sub_21a3b7aab8204cf0bf60c8d69b742f86	submission.created	act_self_dev	2026-12-22T10:34:28.330Z	2026-12-22T10:34:28.332Z	docs: 建立分层公共记忆、Token 纪律与临时产物治理	["task_1bc2557a687b4ef48a740c62084b2af0","clm_2895fe33afb24ababf531ecac52fff9f"]	2026-12-22T10:34:28.332Z
evt_1cde1e5fde1547a1aca099a81a676bd0	prj_self_superagentpluscloud	review	rev_6f61c931859447f8b9adaa950ae5694d	review.confirmed	act_self_reviewer	2026-12-22T10:34:28.342Z	2026-12-22T10:34:28.343Z	\N	["sub_21a3b7aab8204cf0bf60c8d69b742f86","task_1bc2557a687b4ef48a740c62084b2af0"]	2026-12-22T10:34:28.343Z
evt_7f2081ea35bb4e64932fff74bc2d66ae	prj_self_superagentpluscloud	requirement	req_0cc2148b2c1447d59c8a854bec2c6ac7	requirement.submitted	act_self_owner	2026-12-22T10:34:28.352Z	2026-12-22T10:34:28.361Z	\N	[]	2026-12-22T10:34:28.361Z
evt_60703d915b4d43009c85fe1795cbe547	prj_self_superagentpluscloud	requirement	req_0cc2148b2c1447d59c8a854bec2c6ac7	requirement.updated	act_self_owner	2026-12-22T10:34:28.387Z	2026-12-22T10:34:28.387Z	评估完成：accept	["req_0cc2148b2c1447d59c8a854bec2c6ac7"]	2026-12-22T10:34:28.387Z
evt_c4ebcba8e4a04bd092e6038a22e2e166	prj_self_superagentpluscloud	assessment	asm_27a80a2b0d484242bdb21d44d0f315c4	assessment.created	act_self_owner	2026-12-22T10:34:28.371Z	2026-12-22T10:34:28.397Z	项目自身演进	["req_0cc2148b2c1447d59c8a854bec2c6ac7"]	2026-12-22T10:34:28.397Z
evt_7f843fb2541f42feba4ae550aefc366e	prj_self_superagentpluscloud	task	task_3e4a089f6075450fb23f1c51adf3a4b5	task.created	act_self_owner	2026-12-22T10:34:28.407Z	2026-12-22T10:34:28.416Z	P13 概念简化：需求类型 3 种、评估可选、判断点按需	["req_0cc2148b2c1447d59c8a854bec2c6ac7"]	2026-12-22T10:34:28.416Z
evt_49ae22a2a9024062976482997e134ecc	prj_self_superagentpluscloud	task	task_3e4a089f6075450fb23f1c51adf3a4b5	task.updated	act_self_owner	2026-12-22T10:34:28.425Z	2026-12-22T10:34:28.434Z	需求确认，开始开发	["task_3e4a089f6075450fb23f1c51adf3a4b5"]	2026-12-22T10:34:28.434Z
evt_4b54cb23a4954529b37e25fd236c4fd6	prj_self_superagentpluscloud	task	task_3e4a089f6075450fb23f1c51adf3a4b5	claim.claimed	act_self_dev	2026-12-22T10:34:28.445Z	2026-12-22T10:34:28.446Z	认领任务	["task_3e4a089f6075450fb23f1c51adf3a4b5","clm_cceadf40978f48afa010f532f5862613"]	2026-12-22T10:34:28.446Z
evt_40991c8db9fd4f65b9fedab3d8355784	prj_self_superagentpluscloud	submission	sub_f10dc0baea7444ea84c603c08ad634ac	submission.created	act_self_dev	2026-12-22T10:34:28.455Z	2026-12-22T10:34:28.457Z	需求类型、固定格式评估、判断点与按关注点拆解	["task_3e4a089f6075450fb23f1c51adf3a4b5","clm_cceadf40978f48afa010f532f5862613"]	2026-12-22T10:34:28.457Z
evt_a133860557c94c0e8c799ae081f548e5	prj_self_superagentpluscloud	review	rev_ba6e85d6a1cb46e08970a4c6ebd59a67	review.confirmed	act_self_reviewer	2026-12-22T10:34:28.468Z	2026-12-22T10:34:28.470Z	\N	["sub_f10dc0baea7444ea84c603c08ad634ac","task_3e4a089f6075450fb23f1c51adf3a4b5"]	2026-12-22T10:34:28.470Z
evt_9e910b17cde14ea985a87513ea5548b7	prj_self_superagentpluscloud	requirement	req_104fc2e1e9b84c12a1d65014578ef8ab	requirement.submitted	act_self_owner	2026-12-22T10:34:28.504Z	2026-12-22T10:34:28.521Z	\N	[]	2026-12-22T10:34:28.521Z
evt_b30774945a45450eb5c4457a45a29823	prj_self_superagentpluscloud	requirement	req_104fc2e1e9b84c12a1d65014578ef8ab	requirement.updated	act_self_owner	2026-12-22T10:34:28.583Z	2026-12-22T10:34:28.583Z	评估完成：accept	["req_104fc2e1e9b84c12a1d65014578ef8ab"]	2026-12-22T10:34:28.583Z
evt_03839cd98f024e1bab819e5b458401d1	prj_self_superagentpluscloud	assessment	asm_64760a7a2d46472a9ad7fdd5661f47dd	assessment.created	act_self_owner	2026-12-22T10:34:28.543Z	2026-12-22T10:34:28.609Z	项目自身演进	["req_104fc2e1e9b84c12a1d65014578ef8ab"]	2026-12-22T10:34:28.609Z
evt_d50c3a487fcb43d999ac28b0fe97c607	prj_self_superagentpluscloud	task	task_387fcd1ffd1f4848ba4f40b84e852377	task.created	act_self_owner	2026-12-22T10:34:28.633Z	2026-12-22T10:34:28.653Z	P14 主干降级为可选来源，本项目历史作为样例数据	["req_104fc2e1e9b84c12a1d65014578ef8ab"]	2026-12-22T10:34:28.653Z
evt_7f414ebf678d46189d3e7dd9948e056c	prj_self_superagentpluscloud	task	task_387fcd1ffd1f4848ba4f40b84e852377	task.updated	act_self_owner	2026-12-22T10:34:28.678Z	2026-12-22T10:34:28.698Z	需求确认，开始开发	["task_387fcd1ffd1f4848ba4f40b84e852377"]	2026-12-22T10:34:28.698Z
evt_0ddcb147fb514e729ba68a609ffd8e68	prj_self_superagentpluscloud	task	task_387fcd1ffd1f4848ba4f40b84e852377	claim.claimed	act_self_dev	2026-12-22T10:34:28.727Z	2026-12-22T10:34:28.728Z	认领任务	["task_387fcd1ffd1f4848ba4f40b84e852377","clm_0288c1fffc7e4b049d0381eaa6123e01"]	2026-12-22T10:34:28.728Z
evt_90e34171696e4656b149aa5424189b4e	prj_self_superagentpluscloud	submission	sub_2b7d7ca1bb42430a82dbcc96eb9a10ab	submission.created	act_self_dev	2026-12-22T10:34:28.753Z	2026-12-22T10:34:28.758Z	模块边界：任务声明允许路径，提交比对实际改动文件	["task_387fcd1ffd1f4848ba4f40b84e852377","clm_0288c1fffc7e4b049d0381eaa6123e01"]	2026-12-22T10:34:28.758Z
evt_19d029be55a14bc8bea5567bc6bea161	prj_self_superagentpluscloud	review	rev_be29cab81f344260ab40edf61711c38f	review.confirmed	act_self_reviewer	2026-12-22T10:34:28.781Z	2026-12-22T10:34:28.786Z	\N	["sub_2b7d7ca1bb42430a82dbcc96eb9a10ab","task_387fcd1ffd1f4848ba4f40b84e852377"]	2026-12-22T10:34:28.786Z
evt_b7cc3972d72846efa3abce46f5a55f47	prj_self_superagentpluscloud	project_initiation	ini_16b7b44a8351456d875fd948099fbe5c	initiation.created	act_self_owner	2026-12-22T10:47:23.378Z	2026-12-22T10:47:23.411Z	立项记录创建：3 个目标	[]	2026-12-22T10:47:23.411Z
evt_b57fc21cf4d9479daa47e05b53732c31	prj_self_superagentpluscloud	release	rel_1690f0dd97e849febf7e387cd8268eeb	release.planned	system	2026-12-22T10:47:23.435Z	2026-12-22T10:47:23.445Z	版本 0.1.0 已计划	[]	2026-12-22T10:47:23.445Z
evt_455a160c524142a8966c5996938b3cab	prj_self_superagentpluscloud	release	rel_1690f0dd97e849febf7e387cd8268eeb	release.released	act_self_dev	2026-12-22T10:47:23.454Z	2026-12-22T10:47:23.462Z	状态改为 released	[]	2026-12-22T10:47:23.462Z
evt_644c9f5306474902b8c1bef5583f95dd	prj_self_superagentpluscloud	release	rel_c5ae363489124128801276ef5ab1a483	release.planned	system	2026-12-22T10:47:23.474Z	2026-12-22T10:47:23.494Z	版本 0.2.0 已计划	[]	2026-12-22T10:47:23.494Z
evt_e6a1bec97d444a0b88b01350adde24da	prj_self_superagentpluscloud	release	rel_c5ae363489124128801276ef5ab1a483	release.released	act_self_dev	2026-12-22T10:47:23.513Z	2026-12-22T10:47:23.528Z	状态改为 released	[]	2026-12-22T10:47:23.528Z
evt_85eed6550185418c92f4b65adcb1eb51	prj_self_superagentpluscloud	release	rel_0fe7950fd9eb482d906a62825e758f43	release.planned	system	2026-12-22T10:47:23.549Z	2026-12-22T10:47:23.569Z	版本 0.3.0 已计划	[]	2026-12-22T10:47:23.569Z
evt_36631692ad224e5587a3e13743f229ea	prj_self_superagentpluscloud	incident	inc_d295fa0829d54fb48faea11cbcc76005	incident.created	system	2026-12-22T10:47:23.593Z	2026-12-22T10:47:23.613Z	故障登记：旧库启动报 no such column: assignee_id	[]	2026-12-22T10:47:23.613Z
evt_8fe2b786bab6446698cdb4d68569b17a	prj_self_superagentpluscloud	incident	inc_d295fa0829d54fb48faea11cbcc76005	incident.updated	act_self_dev	2026-12-22T10:47:23.644Z	2026-12-22T10:47:23.663Z	状态改为 resolved：已修复并补测试	[]	2026-12-22T10:47:23.663Z
evt_8cbc111062ed418ba584f5152d93d2e9	prj_self_superagentpluscloud	incident	inc_acfd9218607848919315268c1c16a1d2	incident.created	system	2026-12-22T10:47:23.686Z	2026-12-22T10:47:23.705Z	故障登记：PATCH /projects/:id 只改容量会重置两个 SLA	[]	2026-12-22T10:47:23.705Z
evt_afc0df62576c4aa2beea85fdfe64a4f3	prj_self_superagentpluscloud	incident	inc_acfd9218607848919315268c1c16a1d2	incident.updated	act_self_dev	2026-12-22T10:47:23.725Z	2026-12-22T10:47:23.745Z	状态改为 resolved：已修复并补测试	[]	2026-12-22T10:47:23.745Z
evt_afdbad5d531c4492a3f03d8d81a5d64d	prj_1a36171822df45cd845e51349a3802e1	project	prj_1a36171822df45cd845e51349a3802e1	project.created	skby2-import	2026-12-22T11:54:14.666Z	2026-12-22T11:54:14.673Z	时空变源水文模型平台（沙箱模型）的 Web 计算平台：管理 WATA/NODE/RIVL 全汛期水文地理数据，提供可视化分析、模型参数管理与计算调度。	[]	2026-12-22T11:54:14.673Z
evt_7e553becd8e0421ebbba07f5224e710f	prj_1a36171822df45cd845e51349a3802e1	project_repository	repo_b2b48ad72a394838b5ff1254ab1938e6	repository.created	system	2026-12-22T11:54:14.683Z	2026-12-22T11:54:14.691Z	skby2 git@192.168.0.60:TzxHydro/skby2.git	["git@192.168.0.60:TzxHydro/skby2.git"]	2026-12-22T11:54:14.691Z
evt_49807c77bc5e46ac8afc5cc96dcec035	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7e42f9511a6048ac99c4dbf4c9c96090	fact.received	git	2026-12-22T11:54:14.986Z	2026-12-22T11:54:15.002Z	git/commit:48c159f291b391f8bd6128139228f2714cecfb1a	["48c159f291b391f8bd6128139228f2714cecfb1a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.002Z
evt_bb21f498b06a4c70879de671e08bf5a3	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_472655440de142e598877a6cb35aadad	fact.received	git	2026-12-22T11:54:15.009Z	2026-12-22T11:54:15.017Z	git/commit:7237bd3b582ce267aea5a610923bd367cb957108	["7237bd3b582ce267aea5a610923bd367cb957108","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.017Z
evt_d36805f33ddd4efba8ce3e9400be18dc	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_1d20bb505c99406f9b71360787eb5e05	fact.received	git	2026-12-22T11:54:15.024Z	2026-12-22T11:54:15.032Z	git/commit:0eb298adc22fbaeb7b16db32db2bd6da8c135157	["0eb298adc22fbaeb7b16db32db2bd6da8c135157","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.032Z
evt_febefd7d285d4e2a9436859c958aafd2	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_272930b7c7f7410c8ba070f300f25d93	fact.received	git	2026-12-22T11:54:15.039Z	2026-12-22T11:54:15.047Z	git/commit:0d6d30d6e052031068bbb54d56ae83976a5b20be	["0d6d30d6e052031068bbb54d56ae83976a5b20be","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.047Z
evt_d489d658dc6f4341b1f96a36d2b2ff62	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_0305f882faac441cb802449a3b857724	fact.received	git	2026-12-22T11:54:15.055Z	2026-12-22T11:54:15.062Z	git/commit:43fbe0086d5a7f27c6f6b3a7effc2cb7ec1cd918	["43fbe0086d5a7f27c6f6b3a7effc2cb7ec1cd918","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.062Z
evt_9441b5d6e9ce424497248bcd5f4c5e1f	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_891bec16bbbf43089c285f39a7f33d2c	fact.received	git	2026-12-22T11:54:15.070Z	2026-12-22T11:54:15.077Z	git/commit:1f0c326df159f5ef92369646d3ee455f9732ac66	["1f0c326df159f5ef92369646d3ee455f9732ac66","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.077Z
evt_5ea1f220323e48e5b342c015bfaa40ef	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_61087c5193b2491e83917686433039fc	fact.received	git	2026-12-22T11:54:15.085Z	2026-12-22T11:54:15.091Z	git/commit:a3cdaf8c89db287670e43ad63fd3707cef0bf7af	["a3cdaf8c89db287670e43ad63fd3707cef0bf7af","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.091Z
evt_a5a94e890fae435f9ad23e645a8eb202	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ba49a77e841f4186b5b592c62e1866b3	fact.received	git	2026-12-22T11:54:15.099Z	2026-12-22T11:54:15.105Z	git/commit:11f6170969a072c8de191f3b44f35fab6900c3bc	["11f6170969a072c8de191f3b44f35fab6900c3bc","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.105Z
evt_5fd55cc9da244bb0918f4c15f8146068	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_8c393df488524847a936091f1d75e475	fact.received	git	2026-12-22T11:54:15.113Z	2026-12-22T11:54:15.119Z	git/commit:c2901baeae699a4e2653496cfe550623b5ce4ac9	["c2901baeae699a4e2653496cfe550623b5ce4ac9","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.119Z
evt_4bb962336fe847209b28fc3771892fd8	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_9120fbeda71e4f4d802d03741da5ebf3	fact.received	git	2026-12-22T11:54:15.127Z	2026-12-22T11:54:15.134Z	git/commit:841f5b8264ee7652571ff234b7f4a507409db28a	["841f5b8264ee7652571ff234b7f4a507409db28a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.134Z
evt_530cbcc2c5ff4f7cbf9e6eccbacaa061	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_dfe071deeaec49c09fc6088c81c5e897	fact.received	git	2026-12-22T11:54:15.141Z	2026-12-22T11:54:15.149Z	git/commit:46f52553e3c26857ae3eb758f92d9766bdee7435	["46f52553e3c26857ae3eb758f92d9766bdee7435","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.149Z
evt_5f2bf4da4bc049e59625ea687f4e57d5	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_f5dcfa0311c347bfb4e2c877ddf304a6	fact.received	git	2026-12-22T11:54:15.157Z	2026-12-22T11:54:15.165Z	git/commit:541ed579e52aa0d7caa7fde67920443f51e03f55	["541ed579e52aa0d7caa7fde67920443f51e03f55","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.165Z
evt_a09a071a8ebd48ee95cb59077ec3fb6f	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_15e01030be874d5a8d4f30b2fac944f6	fact.received	git	2026-12-22T11:54:15.173Z	2026-12-22T11:54:15.181Z	git/commit:925af06961988094a5c8b2db55debe82b2fe7313	["925af06961988094a5c8b2db55debe82b2fe7313","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.181Z
evt_c34553948f3b438bb4c844fefa03f053	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_48101e4203f542ada5cbaef144babfdb	fact.received	git	2026-12-22T11:54:15.189Z	2026-12-22T11:54:15.197Z	git/commit:31c83d86f9930d9c7a170f6e642759b8d1f83116	["31c83d86f9930d9c7a170f6e642759b8d1f83116","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.197Z
evt_46380b2589b44e60a01214eb25dfde95	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_34b89748b47340a0b48ecd9ea2ea005f	fact.received	git	2026-12-22T11:54:15.205Z	2026-12-22T11:54:15.212Z	git/commit:2a2a3c6f090788d592adbc30057a66ee706e0539	["2a2a3c6f090788d592adbc30057a66ee706e0539","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.212Z
evt_c9dce89c81a04c18b455319518566802	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_2948372899ae44bba766c5ea1203c07b	fact.received	git	2026-12-22T11:54:15.220Z	2026-12-22T11:54:15.228Z	git/commit:03d4427b0d792f48a956ba3316461519bc5e4b30	["03d4427b0d792f48a956ba3316461519bc5e4b30","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.228Z
evt_288d691f115e4f0d86236c85bfd0a8bb	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_245e13b1dfc34129bd937582e346d7cc	fact.received	git	2026-12-22T11:54:15.236Z	2026-12-22T11:54:15.243Z	git/commit:b23a98e9c5bbb3afec55311c320a72f2ea4b3848	["b23a98e9c5bbb3afec55311c320a72f2ea4b3848","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.243Z
evt_4b49ede242124970a5f52d0264095e21	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_47b087d854b040e5b69fd28d29ab700a	fact.received	git	2026-12-22T11:54:15.251Z	2026-12-22T11:54:15.258Z	git/commit:87328135768e517fb86308477adaa7926ce4526a	["87328135768e517fb86308477adaa7926ce4526a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.258Z
evt_13caea9f22da41c3ab5ef702632e1e30	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_807e8a9b827b41b396147609f33afcc9	fact.received	git	2026-12-22T11:54:15.265Z	2026-12-22T11:54:15.271Z	git/commit:98e3f6c81901602a03e49e804509eee59c039300	["98e3f6c81901602a03e49e804509eee59c039300","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.271Z
evt_ec802c003ffc4f808586097ac7175337	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_58e87dd5a64c416aa717b2a6c066514c	fact.received	git	2026-12-22T11:54:15.279Z	2026-12-22T11:54:15.286Z	git/commit:c0ca2ab89274e430fdd13733050c0c55670d3eb7	["c0ca2ab89274e430fdd13733050c0c55670d3eb7","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.286Z
evt_fa7feae944ee4183b89c7d2d6bdd4c51	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_e56d685e1e9d4394837ea8f4ed98a838	fact.received	git	2026-12-22T11:54:15.294Z	2026-12-22T11:54:15.300Z	git/commit:f6ace8f1f1786315960b7fd16a6a3a105d85ef1c	["f6ace8f1f1786315960b7fd16a6a3a105d85ef1c","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.300Z
evt_78cdca15342f444ca080c1ecc6fa9aca	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7774813caf2e4d74a9f041d8dd210eee	fact.received	git	2026-12-22T11:54:15.308Z	2026-12-22T11:54:15.314Z	git/commit:710c142767df0b1291df5c2ab224a6899e380899	["710c142767df0b1291df5c2ab224a6899e380899","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.314Z
evt_3e5c4689a7c147b0a9dfb54b446bc20b	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_a623da348deb4ee7b43ce1748699624a	fact.received	git	2026-12-22T11:54:15.322Z	2026-12-22T11:54:15.328Z	git/commit:ce12bd5191a761b17720d37d7a64e71717674774	["ce12bd5191a761b17720d37d7a64e71717674774","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.328Z
evt_457d3bbe304f4800979f606c4ac3e818	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ab213562c38b4f829251d53e07f3b097	fact.received	git	2026-12-22T11:54:15.336Z	2026-12-22T11:54:15.343Z	git/commit:ecded9947982707475f855a48c64434051df3f65	["ecded9947982707475f855a48c64434051df3f65","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.343Z
evt_04ec5a3f201b4aa7a2d4ea4fef95a1c7	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_43e1f261f1d14508b5501cf0ec9b4f47	fact.received	git	2026-12-22T11:54:15.351Z	2026-12-22T11:54:15.357Z	git/commit:1950fefe1510cff852887dabcb45bb929e1b7ee5	["1950fefe1510cff852887dabcb45bb929e1b7ee5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.357Z
evt_9c31ca2eefd04fa8870278a9fa407973	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_2a0f0de7142548949eba8cdde397a279	fact.received	git	2026-12-22T11:54:15.368Z	2026-12-22T11:54:15.375Z	git/commit:3d64dde11c0c5cbfcf8f04a9ce0577fd9af5f9d0	["3d64dde11c0c5cbfcf8f04a9ce0577fd9af5f9d0","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.375Z
evt_23de31ed4c134f3989e850b35f592dd2	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_8115df111a4b4d6a89769affbd937825	fact.received	git	2026-12-22T11:54:15.383Z	2026-12-22T11:54:15.390Z	git/commit:fd9e664c0de8ddc56499396e4b86bd1f9928e4b3	["fd9e664c0de8ddc56499396e4b86bd1f9928e4b3","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.390Z
evt_4800fbc2aa2b4f6f926e41cb83c5d0a4	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_55bef6ca3d42431f94613e22b6d43c7a	fact.received	git	2026-12-22T11:54:15.400Z	2026-12-22T11:54:15.406Z	git/commit:17e075ccc53ddc873dc3615291bd7b9174dbab3d	["17e075ccc53ddc873dc3615291bd7b9174dbab3d","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.406Z
evt_b2d9a7a9e9754cbcbf89dba6c4829036	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_433c9b64e566482c85486ec0abc23534	fact.received	git	2026-12-22T11:54:15.414Z	2026-12-22T11:54:15.421Z	git/commit:1e0b891bdd9e01f820f4eef811e6c6707b36b87c	["1e0b891bdd9e01f820f4eef811e6c6707b36b87c","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.421Z
evt_f4c5e4d6403d48f9909a7bb6568174cb	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_015f54dd5fab4b53af73a3106466ca5e	fact.received	git	2026-12-22T11:54:15.428Z	2026-12-22T11:54:15.436Z	git/commit:5735ca25264b980b1ecc3113114e589f73ac5cf6	["5735ca25264b980b1ecc3113114e589f73ac5cf6","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.436Z
evt_694f19f1bb99472b956967e31cf257e8	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_497bc8963c6d4f0da579317341906c8f	fact.received	git	2026-12-22T11:54:15.444Z	2026-12-22T11:54:15.452Z	git/commit:24a293c3d1856a45b59b7a44b8e44bb58a7673dd	["24a293c3d1856a45b59b7a44b8e44bb58a7673dd","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.452Z
evt_c348aa46e83544f78209a0eb4418aa83	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_6315e7e1f77e4c1ca4cdf421ad563d4a	fact.received	git	2026-12-22T11:54:15.460Z	2026-12-22T11:54:15.468Z	git/commit:f19603810994c0fd93e37ec6b9dea6f9a19e1c99	["f19603810994c0fd93e37ec6b9dea6f9a19e1c99","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.468Z
evt_f12c94c8b65445a5b2ee4acf35731f53	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ce8f9053a13949578693f48acf1e5a0f	fact.received	git	2026-12-22T11:54:15.475Z	2026-12-22T11:54:15.483Z	git/commit:50a6e63345ae02d5f856c3abafdbd79beb2725d3	["50a6e63345ae02d5f856c3abafdbd79beb2725d3","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.483Z
evt_89292e02dae0480b9930cc9147b3411a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_c82410d45da84a5295c014b161bbf2d2	fact.received	git	2026-12-22T11:54:15.490Z	2026-12-22T11:54:15.498Z	git/commit:1a303d06a61b456c5d9ade59f9b63236bf5e91e0	["1a303d06a61b456c5d9ade59f9b63236bf5e91e0","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.498Z
evt_0df2dafb06904d01b285b250bdf7aee0	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_489cafff63e64854af5b8bc26377178f	fact.received	git	2026-12-22T11:54:15.504Z	2026-12-22T11:54:15.511Z	git/commit:2dff2c3436f4611e498edf599883124ba4dc1fca	["2dff2c3436f4611e498edf599883124ba4dc1fca","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.511Z
evt_bc2b3847b2944ad683cf767aad5bc746	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_83a10e9766fe4d05b9dfecafc6d60b11	fact.received	git	2026-12-22T11:54:15.518Z	2026-12-22T11:54:15.525Z	git/commit:96f76caa2c5276ef0c7b1f277a1f99ab7b17543b	["96f76caa2c5276ef0c7b1f277a1f99ab7b17543b","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.525Z
evt_f9c87a69d4304c378a1f9f944c80330b	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7edbc05c711640b8991bcbd5363ea4d8	fact.received	git	2026-12-22T11:54:15.533Z	2026-12-22T11:54:15.539Z	git/commit:90695a92085aee2534c9090832ccf676cff3dd29	["90695a92085aee2534c9090832ccf676cff3dd29","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.539Z
evt_650d7d2172c54f55abdad5a8a79dc880	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_6b5e8409dbd9432cae81dcb40544165c	fact.received	git	2026-12-22T11:54:15.546Z	2026-12-22T11:54:15.553Z	git/commit:e1624fe35fc2a0a6b3ecccd9a01a16ab6f96919a	["e1624fe35fc2a0a6b3ecccd9a01a16ab6f96919a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.553Z
evt_2aed8b178c4a440486192f36164d3904	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_93e0ea69c3a84897b004a42849975f45	fact.received	git	2026-12-22T11:54:15.561Z	2026-12-22T11:54:15.569Z	git/commit:efede333c6740ee2a63c86f65def551f2978cb61	["efede333c6740ee2a63c86f65def551f2978cb61","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.569Z
evt_6e670c5ddc6b4cf8b3b7e894c34ba117	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d845565e60324985ae6502d32fc991ca	fact.received	git	2026-12-22T11:54:15.578Z	2026-12-22T11:54:15.587Z	git/commit:7533debdadbf7fffcb68a92fc8451c1db477ce88	["7533debdadbf7fffcb68a92fc8451c1db477ce88","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.587Z
evt_b2582016f70b4c91a4be859576939b54	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_23294121f9e04ce18dc31740858be96c	fact.received	git	2026-12-22T11:54:15.594Z	2026-12-22T11:54:15.601Z	git/commit:eaf4b123463e56126841ca0aa5ea14b941a0da08	["eaf4b123463e56126841ca0aa5ea14b941a0da08","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.601Z
evt_6d9fce5f04b54928959652060b385df7	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_646e8d8dd1fa4756a7edcd0490aacafc	fact.received	git	2026-12-22T11:54:15.609Z	2026-12-22T11:54:15.618Z	git/commit:db79a52678a1ea02d037d333aa902e2608c8acf0	["db79a52678a1ea02d037d333aa902e2608c8acf0","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.618Z
evt_87d6b1b8e7b24a70b0473930e34b74be	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ede7f64a1d4e4bcd97997be0e2bd8541	fact.received	git	2026-12-22T11:54:15.626Z	2026-12-22T11:54:15.636Z	git/commit:63a95fbb301d04d36a6f6fdb35fa94b959166ab5	["63a95fbb301d04d36a6f6fdb35fa94b959166ab5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.636Z
evt_f1349be7a7044d5ea58c87257886e899	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_166bd3dc568c49e3b3b6cda191db9658	fact.received	git	2026-12-22T11:54:15.644Z	2026-12-22T11:54:15.651Z	git/commit:df66f4237b6ffc4be80bb81862e3aa78d5beab90	["df66f4237b6ffc4be80bb81862e3aa78d5beab90","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.651Z
evt_161c520cd68146d88c9dec4fcd63c1db	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_8520fb16d295471e89f48bceb18d17ea	fact.received	git	2026-12-22T11:54:15.659Z	2026-12-22T11:54:15.665Z	git/commit:0ea562306f06d60eabb4fc54a1c973a9020138c7	["0ea562306f06d60eabb4fc54a1c973a9020138c7","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.665Z
evt_34d4376872664256aa853e3cfd5f03f8	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_cb2386370c7a4a27a0c97f0ce1bbf6ca	fact.received	git	2026-12-22T11:54:15.673Z	2026-12-22T11:54:15.683Z	git/commit:c931a8c349dcf999cf24b68d191d7693d00059df	["c931a8c349dcf999cf24b68d191d7693d00059df","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.683Z
evt_88f2b36e288942f8889d890cd0215c83	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_35f386b977fb46e0a67b7e6537a09928	fact.received	git	2026-12-22T11:54:15.691Z	2026-12-22T11:54:15.699Z	git/commit:1e8770fedcebcbe223b83d734ddec608d940a544	["1e8770fedcebcbe223b83d734ddec608d940a544","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.699Z
evt_b4270c44f7044af5afa54eea29d2f801	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7d2d73c7dc7a4b47ae9cc728e43de29b	fact.received	git	2026-12-22T11:54:15.706Z	2026-12-22T11:54:15.713Z	git/commit:a13ecba04809fa8d38d557370acb8245a151f934	["a13ecba04809fa8d38d557370acb8245a151f934","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.713Z
evt_cfd619288d6c44ea874d5e9d671a05b5	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ca7b7c3f81fa45cdab1bfb9f1d22468d	fact.received	git	2026-12-22T11:54:15.721Z	2026-12-22T11:54:15.727Z	git/commit:146c51855affd5d000927bdb79ee333a4391fbb0	["146c51855affd5d000927bdb79ee333a4391fbb0","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.727Z
evt_209ebe4639344cf98b1a5f3922de1251	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7af32ac4735147369d39ca3e3bac4b01	fact.received	git	2026-12-22T11:54:15.735Z	2026-12-22T11:54:15.741Z	git/commit:eab9bdc0e94850b42bae669d39b28d59df50ae4d	["eab9bdc0e94850b42bae669d39b28d59df50ae4d","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.741Z
evt_65e9995b50e745e5b78c9cb283ccad31	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_847f1ed6c9184f988fcbaa53295e7d44	fact.received	git	2026-12-22T11:54:15.749Z	2026-12-22T11:54:15.755Z	git/commit:b89826856ad1931a32ee9fb9b755192347bf301e	["b89826856ad1931a32ee9fb9b755192347bf301e","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.755Z
evt_8102fcc78910440cb899e8527bdfdc45	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_2866efe25efb4a688816e1af85e35959	fact.received	git	2026-12-22T11:54:15.763Z	2026-12-22T11:54:15.770Z	git/commit:2c11bef55de3cc39f1d7f4b6ec8156b0a34eb921	["2c11bef55de3cc39f1d7f4b6ec8156b0a34eb921","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.770Z
evt_c93a722062844ef880a40b258e745838	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ffee52b45f4b4f8a9d7f350eb1d588f6	fact.received	git	2026-12-22T11:54:15.777Z	2026-12-22T11:54:15.784Z	git/commit:458e5a6380886857b48afaf85fde456c8024578a	["458e5a6380886857b48afaf85fde456c8024578a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.784Z
evt_4145a3784ea04261ac1563279a740e5f	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_819351876bf04c819611b2966abcaba5	fact.received	git	2026-12-22T11:54:15.792Z	2026-12-22T11:54:15.798Z	git/commit:0063441961db74db4929755f1653862e3a68df8d	["0063441961db74db4929755f1653862e3a68df8d","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.798Z
evt_9c769ebc06d9417190c25948a3a9b414	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_1f0b8b610b414598ad22bfed73212349	fact.received	git	2026-12-22T11:54:15.806Z	2026-12-22T11:54:15.814Z	git/commit:972bcdb9e91c3d3c1ca2a6ca51c77adb72f9876a	["972bcdb9e91c3d3c1ca2a6ca51c77adb72f9876a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.814Z
evt_acd5d6eb1a9247e7ac5f8486f20169ac	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_26aa3f66902549c0af5f7c46761c54ae	fact.received	git	2026-12-22T11:54:15.821Z	2026-12-22T11:54:15.827Z	git/commit:0b741359d2261b818cd19553fe047df4fe0ed5f5	["0b741359d2261b818cd19553fe047df4fe0ed5f5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.827Z
evt_0b52ae0f6f2043f3bddfc0ea42676bf2	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_74b8f8b38b224f87a6afa861724c0fae	fact.received	git	2026-12-22T11:54:15.835Z	2026-12-22T11:54:15.842Z	git/commit:5539e0d4c02ab85e10c2e7c902de580279d1b675	["5539e0d4c02ab85e10c2e7c902de580279d1b675","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.842Z
evt_f8841adf0cf04998977f95d3fb66b451	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_dfa68411c5b349788fab40e3dbc93c3b	fact.received	git	2026-12-22T11:54:15.849Z	2026-12-22T11:54:15.856Z	git/commit:d515a0f79f5f0952b6e1e07dee2415238329ef51	["d515a0f79f5f0952b6e1e07dee2415238329ef51","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.856Z
evt_8e4e5001878542018570d4086ec815b1	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_e1d28d21532a49ea8d98bf39071e6165	fact.received	git	2026-12-22T11:54:15.863Z	2026-12-22T11:54:15.871Z	git/commit:0e51c9c02a18366b0e0a974e943a6b0ba4fb1d34	["0e51c9c02a18366b0e0a974e943a6b0ba4fb1d34","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.871Z
evt_4dbc41a185094d4fa9dfb18604e53eae	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_2fe34b9bdbf04142ac3b1bcb41e57382	fact.received	git	2026-12-22T11:54:15.878Z	2026-12-22T11:54:15.885Z	git/commit:45b4b2f38df9e91f2d3ce31280091f7ace8bc985	["45b4b2f38df9e91f2d3ce31280091f7ace8bc985","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.885Z
evt_ab2bccdf534e4201af658cb4353eb358	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_6340946476484e9587a3718391cc77a0	fact.received	git	2026-12-22T11:54:15.892Z	2026-12-22T11:54:15.900Z	git/commit:7309d5ebb2d277ccc9239e452fb87fa99e28ceaa	["7309d5ebb2d277ccc9239e452fb87fa99e28ceaa","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.900Z
evt_b6a04ef7876e410f8f6dd02ad529c577	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_726e0c177eb6497fbfb5fa0fb6e7b2ce	fact.received	git	2026-12-22T11:54:15.907Z	2026-12-22T11:54:15.914Z	git/commit:d3bdd2553d7c3b883e9a981996c5cd23c2627f7f	["d3bdd2553d7c3b883e9a981996c5cd23c2627f7f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.914Z
evt_9da428c53670451eb2eef30257bb983b	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_1d44d8d209d14dc6856cdf9f83f6e7e2	fact.received	git	2026-12-22T11:54:15.921Z	2026-12-22T11:54:15.928Z	git/commit:f1632e4fb2eaa3e1354720a809e7771aadcd0bed	["f1632e4fb2eaa3e1354720a809e7771aadcd0bed","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.928Z
evt_333d7ed5576b4d64b6f945cdbce68720	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_bead130a2cf74d08bebed9e8018c8273	fact.received	git	2026-12-22T11:54:15.936Z	2026-12-22T11:54:15.942Z	git/commit:d4681ea548fae021113f03d5d4e8bc222f75dae5	["d4681ea548fae021113f03d5d4e8bc222f75dae5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.942Z
evt_c00181d6264041f995d8f6fc9e7129dc	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_329f01b4c7994e75ba77a66dfedc313d	fact.received	git	2026-12-22T11:54:15.950Z	2026-12-22T11:54:15.956Z	git/commit:168a66765a8448fa71da994fa05883b0bae63407	["168a66765a8448fa71da994fa05883b0bae63407","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.956Z
evt_46ff5c1ee8b745d3b2b74ef79e3d5ba1	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_31f85b0bc101482c9913251595b9a75d	fact.received	git	2026-12-22T11:54:15.964Z	2026-12-22T11:54:15.970Z	git/commit:4e12981650e621edf1dc093cd60d2e7ca8d58ae3	["4e12981650e621edf1dc093cd60d2e7ca8d58ae3","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.970Z
evt_17d3dba951584a4386796c1bfaec6bf2	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_37b7bb265ad54cd9bc50dde32b6aa47a	fact.received	git	2026-12-22T11:54:15.977Z	2026-12-22T11:54:15.984Z	git/commit:a57959f24997b5bf20854b1c5b457a9e855abbb5	["a57959f24997b5bf20854b1c5b457a9e855abbb5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.984Z
evt_b523e259f7c84ff4af0f04fcbc5679c9	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_2ca52535b6994c658c3b3b5a9e0eb68d	fact.received	git	2026-12-22T11:54:15.992Z	2026-12-22T11:54:15.998Z	git/commit:9ec4dbada8ce3099306bc437818738774a0db81f	["9ec4dbada8ce3099306bc437818738774a0db81f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:15.998Z
evt_5469c4bc6d7542cfa80b48c862956c5a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_f9dc3a73302c4459a0f9d8b85cfed4ae	fact.received	git	2026-12-22T11:54:16.006Z	2026-12-22T11:54:16.012Z	git/commit:da35d4b501b4498e51f63cf7459793a2617df212	["da35d4b501b4498e51f63cf7459793a2617df212","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.012Z
evt_3e021867af8744709bda9c4f5be90d43	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_18007003f20a46c0bb9cbb73a35cc0b6	fact.received	git	2026-12-22T11:54:16.019Z	2026-12-22T11:54:16.026Z	git/commit:e21ed27a8a18e8b79e7df95c9b0b519a33cab784	["e21ed27a8a18e8b79e7df95c9b0b519a33cab784","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.026Z
evt_1df4693b79594fe297596e28f6d5f466	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_aa469d21dce74832a0cb72c281427c7c	fact.received	git	2026-12-22T11:54:16.035Z	2026-12-22T11:54:16.041Z	git/commit:0d481f0cb7345afedb5127400f78ba378ec0c7ef	["0d481f0cb7345afedb5127400f78ba378ec0c7ef","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.041Z
evt_0f361a56e1744aa9bbc738cd07433167	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d9cb934b32344870a26cbcc76bb0a743	fact.received	git	2026-12-22T11:54:16.049Z	2026-12-22T11:54:16.056Z	git/commit:e0ed617dd04b9330d50ca0203a4fe8de4e19abb4	["e0ed617dd04b9330d50ca0203a4fe8de4e19abb4","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.056Z
evt_3d8432b68eb44ed5b386ab7cd8986411	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_94b313cbdee14c7c9f83d8012b3ef79e	fact.received	git	2026-12-22T11:54:16.064Z	2026-12-22T11:54:16.072Z	git/commit:0d19651c7e5dfb7899e4296bed50668d7899f1a5	["0d19651c7e5dfb7899e4296bed50668d7899f1a5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.072Z
evt_58d4c932ee4741949389a8277a4a2fbc	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7d59f62b0b054944a3427ac82df5755e	fact.received	git	2026-12-22T11:54:16.080Z	2026-12-22T11:54:16.088Z	git/commit:d32ae513a9922b874b7bfa5a26e14fbf008cf94f	["d32ae513a9922b874b7bfa5a26e14fbf008cf94f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.088Z
evt_4b8ab31a3c984c85b8eb75c7b012a453	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_bcdf5ea862ee4d51abd6ac33e0b03108	fact.received	git	2026-12-22T11:54:16.095Z	2026-12-22T11:54:16.103Z	git/commit:df8c7d24c38886524d4bc373460280a9e9090919	["df8c7d24c38886524d4bc373460280a9e9090919","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.103Z
evt_95df6067efc14987b12ed64bc648c790	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_9622d221aa3c476293668c0f561d61a6	fact.received	git	2026-12-22T11:54:16.111Z	2026-12-22T11:54:16.119Z	git/commit:761b4157c89d97a266f7886c191fa1cff7cb5717	["761b4157c89d97a266f7886c191fa1cff7cb5717","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.119Z
evt_d172d22f60944cc78c05c49e35e66883	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_433bc3b27f1f4da6b5ca56a70c1fdd5b	fact.received	git	2026-12-22T11:54:16.127Z	2026-12-22T11:54:16.134Z	git/commit:7771820dd3e22750c7ed41ce2868383c8730530f	["7771820dd3e22750c7ed41ce2868383c8730530f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.134Z
evt_534f671865a441128ac7d6f60fb55c3d	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_3bbf787620f24f3d98cd148d4f02bed7	fact.received	git	2026-12-22T11:54:16.142Z	2026-12-22T11:54:16.149Z	git/commit:4e86b7c782bf2638a9c1eac7625522093af2b6b3	["4e86b7c782bf2638a9c1eac7625522093af2b6b3","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.149Z
evt_910263b814ca4d1ba5aa6ab79fa16757	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_f3eda4bb95ef44809e96243ac6e7c5c8	fact.received	git	2026-12-22T11:54:16.157Z	2026-12-22T11:54:16.163Z	git/commit:1d1882a2390111537435f7e3cd772fe52f5cf0c8	["1d1882a2390111537435f7e3cd772fe52f5cf0c8","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.163Z
evt_7251c4f3aa2a46cd82a760c696b0db1a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d188b7341eaf47cfae24d17ae07ae2dd	fact.received	git	2026-12-22T11:54:16.171Z	2026-12-22T11:54:16.177Z	git/commit:81f40fc2779f1e9309822aa50898fc6d7f59c470	["81f40fc2779f1e9309822aa50898fc6d7f59c470","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.177Z
evt_6089ac4c44a744408c342d8ac369c192	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_1265746f3e2d49af93b4b3dccd7a85df	fact.received	git	2026-12-22T11:54:16.185Z	2026-12-22T11:54:16.192Z	git/commit:4929caab691af984ebea10eaeb11d8f81de866c5	["4929caab691af984ebea10eaeb11d8f81de866c5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.192Z
evt_8e5011f1b7014e94916f5f677a0d64b9	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_3eff9258496d412191cf51eef462da82	fact.received	git	2026-12-22T11:54:16.199Z	2026-12-22T11:54:16.205Z	git/commit:720ed5a88a718ab3be566a23f898da1c7796d448	["720ed5a88a718ab3be566a23f898da1c7796d448","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.205Z
evt_771ded464d924d7685cebc7f0cf0f264	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_4117e1ab7332446a969dab52d67cd15a	fact.received	git	2026-12-22T11:54:16.213Z	2026-12-22T11:54:16.219Z	git/commit:7fae6c7b7586045c363736ac94fc68b521456198	["7fae6c7b7586045c363736ac94fc68b521456198","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.219Z
evt_e40cfbc3b3914b219bf744071be726ba	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_82eb7bcf70e04587bb179400c0453416	fact.received	git	2026-12-22T11:54:16.227Z	2026-12-22T11:54:16.233Z	git/commit:b3a9671e3bfee7b8c48a7e9e6bd3839225d2ea9a	["b3a9671e3bfee7b8c48a7e9e6bd3839225d2ea9a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.233Z
evt_59ef9da6e04f4a068c3da023b6af8e65	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_0e2287a1ecf84746aea837f67d98df27	fact.received	git	2026-12-22T11:54:16.241Z	2026-12-22T11:54:16.249Z	git/commit:4aebac57b58872d2126f72ff4c32303b4d7cab75	["4aebac57b58872d2126f72ff4c32303b4d7cab75","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.249Z
evt_7e226687ca5043428cf0d0ce2d692ff6	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_4316f2fed8e842d2b6803c9025241c6d	fact.received	git	2026-12-22T11:54:16.261Z	2026-12-22T11:54:16.268Z	git/commit:4104f9aac34ad7e2ee037a7e07961379c3cb2879	["4104f9aac34ad7e2ee037a7e07961379c3cb2879","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.268Z
evt_18855033ad024733bec3919d9c119b77	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d33d0334d631455a890a700ddc57277d	fact.received	git	2026-12-22T11:54:16.276Z	2026-12-22T11:54:16.283Z	git/commit:9e070968fe53e7f73f27d198075754d32f1c2a0f	["9e070968fe53e7f73f27d198075754d32f1c2a0f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.283Z
evt_c4bffbca39cd4cd2844743f5bbd9f3db	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_f063b1a5192f4ba59ccbe898e85fde30	fact.received	git	2026-12-22T11:54:16.291Z	2026-12-22T11:54:16.299Z	git/commit:66cdef4a211d560e1147e0f2fd300e844fe11581	["66cdef4a211d560e1147e0f2fd300e844fe11581","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.299Z
evt_2e44e0d55a544238a9231ccba600b753	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_8155ad677d994281a2b4c06b1ac4c9fc	fact.received	git	2026-12-22T11:54:16.307Z	2026-12-22T11:54:16.313Z	git/commit:42c273193d72f4b90edb5f4f99b7512bd26aceb7	["42c273193d72f4b90edb5f4f99b7512bd26aceb7","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.313Z
evt_7a6f8da60eca4aa0ac8dd00aee11b887	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d55331462b494a09873ec845f874a2ae	fact.received	git	2026-12-22T11:54:16.321Z	2026-12-22T11:54:16.329Z	git/commit:8471ea9b445fef74012052e325a4008b516e4049	["8471ea9b445fef74012052e325a4008b516e4049","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.329Z
evt_1b121437ae8e4ca7b76502cc949e05ac	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_b2aabf5c885a4447b5cc6788d38ab75d	fact.received	git	2026-12-22T11:54:16.336Z	2026-12-22T11:54:16.344Z	git/commit:ee1b83815c28a2c3915734a7761300226d6c5b98	["ee1b83815c28a2c3915734a7761300226d6c5b98","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.344Z
evt_8065dda43e6743558ba807e796dbe883	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_a53e5a60aec448228b4bd541218cbc06	fact.received	git	2026-12-22T11:54:16.351Z	2026-12-22T11:54:16.357Z	git/commit:df039c47b95be14aeb950117abddd98fc9f0aa7b	["df039c47b95be14aeb950117abddd98fc9f0aa7b","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.357Z
evt_13398b3b2e564226a897d151a966ddb7	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_62240a80be3b44c1aaf214a6a0643b64	fact.received	git	2026-12-22T11:54:16.365Z	2026-12-22T11:54:16.371Z	git/commit:31ea1c0bc281a30eb7e8dbbf564080ad404a80b0	["31ea1c0bc281a30eb7e8dbbf564080ad404a80b0","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.371Z
evt_33c3b3a422b840aa857231c5b4fbf15a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_719626b2d8c643169e1068fddfdc9f39	fact.received	git	2026-12-22T11:54:16.379Z	2026-12-22T11:54:16.385Z	git/commit:50eaa9ee35650682112601f1bd37c8c9e75416a8	["50eaa9ee35650682112601f1bd37c8c9e75416a8","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.385Z
evt_299e2514a502422fa54bbd9d744c5b68	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_b4d0c129c73649c5b8ab58c812fb426b	fact.received	git	2026-12-22T11:54:16.393Z	2026-12-22T11:54:16.399Z	git/commit:a1cc8626e472e5607da3b97c9657de3b1a7b9409	["a1cc8626e472e5607da3b97c9657de3b1a7b9409","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.399Z
evt_2db3bce767b6484187d98dc62dd52e28	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_dc276138091d45c0affcc5bbfdc0c70d	fact.received	git	2026-12-22T11:54:16.407Z	2026-12-22T11:54:16.413Z	git/commit:e2bba601911793e3edf7a3d8f935dace8845fbf9	["e2bba601911793e3edf7a3d8f935dace8845fbf9","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.413Z
evt_4071d47eb11d4c02a94bc6bcb969f9df	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_41c6794379034bbda3ec7c81718866d1	fact.received	git	2026-12-22T11:54:16.421Z	2026-12-22T11:54:16.428Z	git/commit:ade26d75bb2eaa00479499b056fa6459bcd14bc9	["ade26d75bb2eaa00479499b056fa6459bcd14bc9","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.428Z
evt_6caad8932a09412d8b1f2e2aa8997525	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_00db021ec6404f989dba3469291606f3	fact.received	git	2026-12-22T11:54:16.436Z	2026-12-22T11:54:16.442Z	git/commit:a204ecdfbc5244fa817ce20aad2488965c5b0a9b	["a204ecdfbc5244fa817ce20aad2488965c5b0a9b","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.442Z
evt_8e42c57a10534b118566ac1c1662191a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ab89de3399a24677953d2e239158bf02	fact.received	git	2026-12-22T11:54:16.450Z	2026-12-22T11:54:16.457Z	git/commit:d9bcb83f2d99673b692e5b9ef4d0fcd773295d1a	["d9bcb83f2d99673b692e5b9ef4d0fcd773295d1a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.457Z
evt_7cf6d3f100554e8e977987f521450e91	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7c9bdb2d2cbc4eeea0396f201f666554	fact.received	git	2026-12-22T11:54:16.466Z	2026-12-22T11:54:16.473Z	git/commit:f18cf38e5cc25dfee183013ac362051130ae148a	["f18cf38e5cc25dfee183013ac362051130ae148a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.473Z
evt_8d5a5c37600946f68ba25bb39cf895e8	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_cd9f3773ec0f4c21986bd8d971d8a242	fact.received	git	2026-12-22T11:54:16.481Z	2026-12-22T11:54:16.490Z	git/commit:85fc6b202c82dfec1fe46c77f6b1a5d411ece72a	["85fc6b202c82dfec1fe46c77f6b1a5d411ece72a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.490Z
evt_821033b093a0484ebb129b214a51e092	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_3e054b96f6d74a78b5561e0a22ffb6cc	fact.received	git	2026-12-22T11:54:16.500Z	2026-12-22T11:54:16.509Z	git/commit:3a0c699d6e4966e857749ad58d73416819298173	["3a0c699d6e4966e857749ad58d73416819298173","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.509Z
evt_0fe4443c6ecf446bba65e8d89334b8c5	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_557021302c9a42a1b1001756c0080f42	fact.received	git	2026-12-22T11:54:16.517Z	2026-12-22T11:54:16.525Z	git/commit:9363d1b98120c1a7bf0616045f5da0ec759a9bde	["9363d1b98120c1a7bf0616045f5da0ec759a9bde","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.525Z
evt_4a302f53691248a784de0c1d3b77a5be	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_b149721b3e754322a9afa8fc0837632e	fact.received	git	2026-12-22T11:54:16.532Z	2026-12-22T11:54:16.540Z	git/commit:cc96d7f19807a3bc4b2fa4b0094e7df39c7025ed	["cc96d7f19807a3bc4b2fa4b0094e7df39c7025ed","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.540Z
evt_a75f1770801740e8948af0c23080e6da	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d1e88f5da1c04fca9a0de66da7a45c30	fact.received	git	2026-12-22T11:54:16.547Z	2026-12-22T11:54:16.555Z	git/commit:60ca5a19e7e35241fffa258b809676ac3b31d2e1	["60ca5a19e7e35241fffa258b809676ac3b31d2e1","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.555Z
evt_eaab435c87104ca482a8088b468cdd06	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7ca64ca663754698ba51d3f33d3586c0	fact.received	git	2026-12-22T11:54:16.563Z	2026-12-22T11:54:16.570Z	git/commit:401c2c16eb840c1c65e6e0cc9c9c4e352a728f0b	["401c2c16eb840c1c65e6e0cc9c9c4e352a728f0b","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.570Z
evt_aad9e284acb04038bf0daa36c540a763	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ca173c5e75204cee938a13f5edc84807	fact.received	git	2026-12-22T11:54:16.578Z	2026-12-22T11:54:16.586Z	git/commit:7f2d23148f1d917fb0224dc7c7ef506c8703c02f	["7f2d23148f1d917fb0224dc7c7ef506c8703c02f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.586Z
evt_72597e036cef4fb592b4dfb99456bb3a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_cc83ab8a1e9541e68d5abb30c24366d4	fact.received	git	2026-12-22T11:54:16.594Z	2026-12-22T11:54:16.600Z	git/commit:924128ce5177e86e4ba44395c52237dd76f5ee0f	["924128ce5177e86e4ba44395c52237dd76f5ee0f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.600Z
evt_1b06b70db5b249f78958f8f135f2f062	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_3c1d9c5c97604189ad032433daa738fb	fact.received	git	2026-12-22T11:54:16.608Z	2026-12-22T11:54:16.614Z	git/commit:4254d1d381919d840e4bd34e54122e335a21ac9a	["4254d1d381919d840e4bd34e54122e335a21ac9a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.614Z
evt_555bdbab950546c9880744cd78f5b33a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_4608d25368e444c28a0bbc406b8b4081	fact.received	git	2026-12-22T11:54:16.622Z	2026-12-22T11:54:16.628Z	git/commit:a0cb07880095def52e7a7c3fb810080b1fdaf990	["a0cb07880095def52e7a7c3fb810080b1fdaf990","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.628Z
evt_fdf1928bf3bc4d4d8b0e24a806c35940	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_da5f6a5e46de47a79837e5f4e6e2f29e	fact.received	git	2026-12-22T11:54:16.636Z	2026-12-22T11:54:16.642Z	git/commit:f17361c72d18c45645d7404595412ea8970075ed	["f17361c72d18c45645d7404595412ea8970075ed","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.642Z
evt_2c667e681fcb40ed8cc1166430c03d9a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7f436908c3d64e4d81829934d7edd193	fact.received	git	2026-12-22T11:54:16.650Z	2026-12-22T11:54:16.656Z	git/commit:9c2a15841741852e9a3202111d68822c70613817	["9c2a15841741852e9a3202111d68822c70613817","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.656Z
evt_bcdf90fa62e24f7a806a03be342402d0	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_c042372c32594c1c8a2baa0613822639	fact.received	git	2026-12-22T11:54:16.664Z	2026-12-22T11:54:16.670Z	git/commit:8f56b6986010fa832ca74149c783f69ba5a738f7	["8f56b6986010fa832ca74149c783f69ba5a738f7","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.670Z
evt_227a6134c1ed41768a8b04c06af1d92f	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_79c441e2de694b1b9187f9bd20def157	fact.received	git	2026-12-22T11:54:16.678Z	2026-12-22T11:54:16.684Z	git/commit:bf4d3b2344674a626be2f057e2d29aa20258271f	["bf4d3b2344674a626be2f057e2d29aa20258271f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.684Z
evt_2a5d3d56094742a0a83a952486235422	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_2d02e112b2914330b0cf9c8207f83567	fact.received	git	2026-12-22T11:54:16.692Z	2026-12-22T11:54:16.699Z	git/commit:b1ed31fa6caba75786fbf7948fcc5fe312a396eb	["b1ed31fa6caba75786fbf7948fcc5fe312a396eb","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.699Z
evt_a7e95409cd3d4438ad488f2b194fd54d	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_2b40467bf7b241639a159961f1a6311f	fact.received	git	2026-12-22T11:54:16.706Z	2026-12-22T11:54:16.713Z	git/commit:a08d6de354dd51c476dab4e8f1652bce7a49803d	["a08d6de354dd51c476dab4e8f1652bce7a49803d","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.713Z
evt_5a998179274a44389c37676f674ceaf2	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_5213f8bffb2f4bafb1c2a38f57671333	fact.received	git	2026-12-22T11:54:16.721Z	2026-12-22T11:54:16.728Z	git/commit:28b7142dd1f42e02f89f5095a4cc305369121ee2	["28b7142dd1f42e02f89f5095a4cc305369121ee2","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.728Z
evt_1fc69ec4ee474030a95ffdb6573706b0	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_849646e9cbaf4b2899c357198041bff0	fact.received	git	2026-12-22T11:54:16.735Z	2026-12-22T11:54:16.742Z	git/commit:e0a6118fc182b10445b64911bd50a649608354db	["e0a6118fc182b10445b64911bd50a649608354db","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.742Z
evt_7f08ce98680f4c80b2348897d22555f4	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ec35beaf25c9427fb6bba0492f2d8924	fact.received	git	2026-12-22T11:54:16.750Z	2026-12-22T11:54:16.756Z	git/commit:d964caabd7a4d64b76bc26005344b9a72139b6c7	["d964caabd7a4d64b76bc26005344b9a72139b6c7","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.756Z
evt_0c5836be9f5c4367a6ab4e94577dca34	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_4d114439287c410ab57313fb2f4f2b3a	fact.received	git	2026-12-22T11:54:16.764Z	2026-12-22T11:54:16.771Z	git/commit:138308cb8b15db2554905dbc6a972df840bd2cca	["138308cb8b15db2554905dbc6a972df840bd2cca","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.771Z
evt_62f77ac1719047119475062bb667e947	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_149fa9616d244f6db617588745d980d2	fact.received	git	2026-12-22T11:54:16.779Z	2026-12-22T11:54:16.786Z	git/commit:ff705df14d1c7acda13d5f26d6fc8ec396698e02	["ff705df14d1c7acda13d5f26d6fc8ec396698e02","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.786Z
evt_d1d030d250d24bc2a0a0a116b499c5b3	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_bcba810f3ab94b6f91155c47b7f099ca	fact.received	git	2026-12-22T11:54:16.793Z	2026-12-22T11:54:16.800Z	git/commit:59ca1853f42c4a7c125408a4479c7a686abd8d3b	["59ca1853f42c4a7c125408a4479c7a686abd8d3b","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.800Z
evt_14098b83146c494b90dfaf1cb6e0c263	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_c45df90d5687409f91b04dadca12f0d9	fact.received	git	2026-12-22T11:54:16.807Z	2026-12-22T11:54:16.814Z	git/commit:e2230fe13a3330bda406a101af3c02a2846d45de	["e2230fe13a3330bda406a101af3c02a2846d45de","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.814Z
evt_0da42a889f4d4232a1736f2b327d4642	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_1affe28822d846c2871d4553492515e8	fact.received	git	2026-12-22T11:54:16.822Z	2026-12-22T11:54:16.828Z	git/commit:1d69fe661beae99638767c31d47373b0f7e3c4e2	["1d69fe661beae99638767c31d47373b0f7e3c4e2","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.828Z
evt_ab13e71b811a4cc5826eccfdc6a7c60d	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_f72403df5f624511a0220cf73c79cd8e	fact.received	git	2026-12-22T11:54:16.836Z	2026-12-22T11:54:16.842Z	git/commit:bb5f18864fa8c9482cd43df54558c2c652b2f370	["bb5f18864fa8c9482cd43df54558c2c652b2f370","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.842Z
evt_aa1962016bd6475485cfb5affdfdb282	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_6ba7a689ad6141a9b0cceb4b29154c94	fact.received	git	2026-12-22T11:54:16.849Z	2026-12-22T11:54:16.856Z	git/commit:0f388d7550c1e46f9a2467a83413ed74f4dbfd4b	["0f388d7550c1e46f9a2467a83413ed74f4dbfd4b","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.856Z
evt_9ad297f464194fbaa2f1bbc7bfdbef4b	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_4b10ae451bf34097b61733c61fbe4418	fact.received	git	2026-12-22T11:54:16.863Z	2026-12-22T11:54:16.870Z	git/commit:8129d9ec0645863d1b8c74ea156469220f67f0bc	["8129d9ec0645863d1b8c74ea156469220f67f0bc","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.870Z
evt_242b16f02de641c8a27a26b9c5bd0026	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_69a330ca479545c19ce67ee2ef2c5ce5	fact.received	git	2026-12-22T11:54:16.877Z	2026-12-22T11:54:16.884Z	git/commit:34aef1e6a4062d42e3861fac6ce73ed28bae37f8	["34aef1e6a4062d42e3861fac6ce73ed28bae37f8","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.884Z
evt_2bda4a6f2ea74709a7c1d36d99704153	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_04dc3118ccde4f75805392998db4b5f1	fact.received	git	2026-12-22T11:54:16.892Z	2026-12-22T11:54:16.898Z	git/commit:6fb6c9967c653540ca28e5b24af5e7b0b88a7af1	["6fb6c9967c653540ca28e5b24af5e7b0b88a7af1","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.898Z
evt_8dfd32c58f874f8c8c5fb6acf6327228	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_0828730e0a8a4b35b308fa6dead0ba37	fact.received	git	2026-12-22T11:54:16.905Z	2026-12-22T11:54:16.912Z	git/commit:e087bf10860770815abcb69ce7c9ac404366b7cc	["e087bf10860770815abcb69ce7c9ac404366b7cc","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.912Z
evt_7bb8b72689e74daeb8cb289026c0458e	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_4ecf9d1044db4ff899a674c7bbba45ab	fact.received	git	2026-12-22T11:54:16.919Z	2026-12-22T11:54:16.930Z	git/commit:ba1628af4872b60550128fe05cd12ddf200f2d1a	["ba1628af4872b60550128fe05cd12ddf200f2d1a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.930Z
evt_95667778ef4441e191464d46f0b07190	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7992344d4cdb4acb99b6e878a3843fcc	fact.received	git	2026-12-22T11:54:16.938Z	2026-12-22T11:54:16.945Z	git/commit:34ce1c29345d0eb618ee60447108fd57b7d38717	["34ce1c29345d0eb618ee60447108fd57b7d38717","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.945Z
evt_35901463f5864abbb5675fb45c8a3783	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_966193795e6a4bbd90216144c16951fd	fact.received	git	2026-12-22T11:54:16.953Z	2026-12-22T11:54:16.961Z	git/commit:d598f607934d07661c06c68f38402589a4334b63	["d598f607934d07661c06c68f38402589a4334b63","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.961Z
evt_73acfc49e2dd44b6be992fb2910a262f	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_cb4d22a419e84959ba0f55f7d4d33c19	fact.received	git	2026-12-22T11:54:16.969Z	2026-12-22T11:54:16.977Z	git/commit:b5471d24035bf3cede9aef9f3a56ba5fef05f3fc	["b5471d24035bf3cede9aef9f3a56ba5fef05f3fc","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.977Z
evt_eef83828c3eb4e7ca4b2367497f125c4	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7a1d640802594a0db8f8ef69c9baa5d5	fact.received	git	2026-12-22T11:54:16.985Z	2026-12-22T11:54:16.993Z	git/commit:77135d0971e2ab1aac5c9d8e90371b0509beb9c7	["77135d0971e2ab1aac5c9d8e90371b0509beb9c7","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:16.993Z
evt_b6483c7a2d0d40dfa40b0d02fd5e57fa	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_1f27bddede8a481fa9031e2bf20169b8	fact.received	git	2026-12-22T11:54:17.001Z	2026-12-22T11:54:17.007Z	git/commit:f7029690c6262f166668cd5a499060abdc91ac89	["f7029690c6262f166668cd5a499060abdc91ac89","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.007Z
evt_c5a4854e57f540db9e0b642499511853	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_5785fb24942c412584ca3b703614b866	fact.received	git	2026-12-22T11:54:17.014Z	2026-12-22T11:54:17.021Z	git/commit:461e432f6d1d1a9b85dfeb8ea5c601a3b15b3b37	["461e432f6d1d1a9b85dfeb8ea5c601a3b15b3b37","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.021Z
evt_3fe378cb5ad64549a5715edf68443509	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_02709ff54b60492d9d2f583ff562afa4	fact.received	git	2026-12-22T11:54:17.029Z	2026-12-22T11:54:17.035Z	git/commit:3e141c1a58659c3687b5780c207e2c232f49df0e	["3e141c1a58659c3687b5780c207e2c232f49df0e","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.035Z
evt_1a950246ed664f00974c8b2c25859edf	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_5f96a33f4935400fb07eac70b85ad3ca	fact.received	git	2026-12-22T11:54:17.043Z	2026-12-22T11:54:17.050Z	git/commit:0ffd0215c6c98d5debf6ca03e3cd05c8de5c76a3	["0ffd0215c6c98d5debf6ca03e3cd05c8de5c76a3","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.050Z
evt_01dba160e7f54072bb5bc7afd198e8f8	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_9fce46462e754374aaa1b14725794ae2	fact.received	git	2026-12-22T11:54:17.058Z	2026-12-22T11:54:17.064Z	git/commit:ef7ea5f4cf0e84b10b102610c35025bd55ce0dcd	["ef7ea5f4cf0e84b10b102610c35025bd55ce0dcd","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.064Z
evt_d273e5745bcc47ec8d003f04748ba765	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_4e10b5397e5e4d919103c2d3520cd9db	fact.received	git	2026-12-22T11:54:17.071Z	2026-12-22T11:54:17.078Z	git/commit:de6c1d630081f0118f7af70b48000ee5e96d23e2	["de6c1d630081f0118f7af70b48000ee5e96d23e2","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.078Z
evt_622238de685e4504a532a3e09885d5b7	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_551f94978b5e4e10816662e9fc4d9185	fact.received	git	2026-12-22T11:54:17.087Z	2026-12-22T11:54:17.093Z	git/commit:3cb7430629c3aa0eaa43d75da911ff5ef2648597	["3cb7430629c3aa0eaa43d75da911ff5ef2648597","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.093Z
evt_bbabb410c3864be6a00eef256793cf9d	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_76edf2bc8b984584abc354f941a992a4	fact.received	git	2026-12-22T11:54:17.101Z	2026-12-22T11:54:17.107Z	git/commit:48794e6a3d0e00d1942386c5681b5f832c00601a	["48794e6a3d0e00d1942386c5681b5f832c00601a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.107Z
evt_4b7dc87957ad467f90aaf5093609985e	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_4c88cd2860ca4965a653df4d7bfa1096	fact.received	git	2026-12-22T11:54:17.114Z	2026-12-22T11:54:17.121Z	git/commit:496c7ea604bd5ebc34732d7dfe78ab24d1a9ceb1	["496c7ea604bd5ebc34732d7dfe78ab24d1a9ceb1","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.121Z
evt_cf90ecdf4c244db1a811dfef9d9d3f17	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_e98113137a244d86b01104e5ef224a92	fact.received	git	2026-12-22T11:54:17.128Z	2026-12-22T11:54:17.135Z	git/commit:d6adcff44765282fac2c4dc2ea6e287f1cd81ee1	["d6adcff44765282fac2c4dc2ea6e287f1cd81ee1","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.135Z
evt_912a1c29007742ab996f207e705f268a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_1b07efa0ca7e422bb7f58611858cd863	fact.received	git	2026-12-22T11:54:17.143Z	2026-12-22T11:54:17.149Z	git/commit:9d97b9fab4c2aadb3401eeaf3bbb5382dfdb4527	["9d97b9fab4c2aadb3401eeaf3bbb5382dfdb4527","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.149Z
evt_daebe6fc5644472797b84ea88263d623	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_be83e6387037428b9f6736d88c05bedf	fact.received	git	2026-12-22T11:54:17.156Z	2026-12-22T11:54:17.163Z	git/commit:304a0f019925a6ee5ce59cb8dbe0cf2df74bd6b6	["304a0f019925a6ee5ce59cb8dbe0cf2df74bd6b6","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.163Z
evt_e7f787fc94ae4d61b52970c8f2fc936a	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_cab64faa39f2407aa5ead3507208c22e	fact.received	git	2026-12-22T11:54:17.172Z	2026-12-22T11:54:17.178Z	git/commit:76e6e53e31e39fa2072af4a059ee6996d05a9f3a	["76e6e53e31e39fa2072af4a059ee6996d05a9f3a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.178Z
evt_850dcc2367c14e868b65bf332c49aee2	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d1d52393d8444916a242d1f8a5fc3d1a	fact.received	git	2026-12-22T11:54:17.187Z	2026-12-22T11:54:17.194Z	git/commit:92e1cd318420e34bf36fd651fdfc055787aeb3ff	["92e1cd318420e34bf36fd651fdfc055787aeb3ff","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.194Z
evt_d7e04cb0f256422d962ee201067aa950	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_af594e822dde4e438394455585d575aa	fact.received	git	2026-12-22T11:54:17.202Z	2026-12-22T11:54:17.209Z	git/commit:277a49805b874e3e796805d470b319c7ec88cd09	["277a49805b874e3e796805d470b319c7ec88cd09","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.209Z
evt_3779919d121141368dadcaa35501cc60	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_bc17aca3eed040188566874bf9ab3278	fact.received	git	2026-12-22T11:54:17.217Z	2026-12-22T11:54:17.224Z	git/commit:21bd663f509e29df34496e02ec604c45d2eed71a	["21bd663f509e29df34496e02ec604c45d2eed71a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.224Z
evt_f8432e155ce74591a9af036178dd4f48	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_e1a4f7b4544a4816a4bfc92ed91450e1	fact.received	git	2026-12-22T11:54:17.232Z	2026-12-22T11:54:17.239Z	git/commit:9103a32e057c96ad8ce8aa51c06292cf37911d83	["9103a32e057c96ad8ce8aa51c06292cf37911d83","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.239Z
evt_e86a10e1b48c4c869885a5815bffccd6	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_ddd38c5277e642fe8d9fd447396d673f	fact.received	git	2026-12-22T11:54:17.247Z	2026-12-22T11:54:17.255Z	git/commit:54cc8933fc7f543fe7ad156849cbb367263603d0	["54cc8933fc7f543fe7ad156849cbb367263603d0","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.255Z
evt_06b43720671c4e3b9862a40af6b1bef4	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_49774f3bc4734ed6bc568c586532b4a9	fact.received	git	2026-12-22T11:54:17.262Z	2026-12-22T11:54:17.278Z	git/commit:57ce3cbcf7d61a7aa218e0fac74132a011478948	["57ce3cbcf7d61a7aa218e0fac74132a011478948","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.278Z
evt_eb324fedc8094784b7daea877ab14486	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_278c477c44f540baa1caa1c48167a778	fact.received	git	2026-12-22T11:54:17.290Z	2026-12-22T11:54:17.297Z	git/commit:022eb3ce744ac6d108fe6bdbaf42587dd4cd85e4	["022eb3ce744ac6d108fe6bdbaf42587dd4cd85e4","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.297Z
evt_129106fbbdc0474d99f2c967207b3358	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_0ce15cce395140a0b6c526666131af83	fact.received	git	2026-12-22T11:54:17.305Z	2026-12-22T11:54:17.312Z	git/commit:8ced1ae9c3a1e968dade09df4a8011ef501c4a68	["8ced1ae9c3a1e968dade09df4a8011ef501c4a68","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.312Z
evt_ea7c378879c5495b979175297b61cd2b	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_0eae5f58df1f48a58656db0019953502	fact.received	git	2026-12-22T11:54:17.320Z	2026-12-22T11:54:17.326Z	git/commit:18def2ffc933ca90cda89798cfd3b1c850d19d1c	["18def2ffc933ca90cda89798cfd3b1c850d19d1c","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.326Z
evt_fe8f673be6f54a7ebb68f2e4e9b69aa1	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_8cf86873b4f540faaa002021e8bc468a	fact.received	git	2026-12-22T11:54:17.333Z	2026-12-22T11:54:17.341Z	git/commit:78b46c9da42d5559af1bd88e3952c3245069cf65	["78b46c9da42d5559af1bd88e3952c3245069cf65","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.341Z
evt_0aa6a2ce244a41d9853ad77be3d7b030	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_021999467fc24ce584ae641e736397e1	fact.received	git	2026-12-22T11:54:17.348Z	2026-12-22T11:54:17.354Z	git/commit:6ef8c5834861155ad2280776b990e4d6fef3951c	["6ef8c5834861155ad2280776b990e4d6fef3951c","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.354Z
evt_614ab35cd7dd449387d3b811cee11818	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_34f0962df9d74845bfadf112443e148a	fact.received	git	2026-12-22T11:54:17.362Z	2026-12-22T11:54:17.367Z	git/commit:d0c610e735e17e882ce79f3eec6384fe184cf76e	["d0c610e735e17e882ce79f3eec6384fe184cf76e","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.367Z
evt_d710e4041e7c45458f8d817086f4f3b5	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_a5dd4c9d45e442baa80efd6925a19b93	fact.received	git	2026-12-22T11:54:17.375Z	2026-12-22T11:54:17.381Z	git/commit:ac213479f6e3d4dd9bc1fb417836f1f13cd208a4	["ac213479f6e3d4dd9bc1fb417836f1f13cd208a4","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.381Z
evt_eb437afe7f084d77a2b090a0d407e633	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_75d687f60bea4d049f13a79804eb9c08	fact.received	git	2026-12-22T11:54:17.389Z	2026-12-22T11:54:17.396Z	git/commit:055acfc0dd4bf6ecdecd85c7feaebeac99e493c2	["055acfc0dd4bf6ecdecd85c7feaebeac99e493c2","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.396Z
evt_c1bd366bc434467db6ebcec1b07c9f0b	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_68bfc7c022ab4311ba8490ef2ca4152d	fact.received	git	2026-12-22T11:54:17.404Z	2026-12-22T11:54:17.411Z	git/commit:d5b8d5646ccb68b46e3c9bbc8ebdb41a6bda529b	["d5b8d5646ccb68b46e3c9bbc8ebdb41a6bda529b","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.411Z
evt_2503f26c48ca42c48afe16d4ea27fd2d	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_03d6312b1fca4403a34976eadab471ed	fact.received	git	2026-12-22T11:54:17.419Z	2026-12-22T11:54:17.425Z	git/commit:43fb219fb185086164942a2169ca4a7f4f837805	["43fb219fb185086164942a2169ca4a7f4f837805","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.425Z
evt_966e0b4044894004b6d990ee133c42d4	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_2728224dd28b4983a1a48676ac778e22	fact.received	git	2026-12-22T11:54:17.433Z	2026-12-22T11:54:17.440Z	git/commit:22e50d7cc11ff8717f0c59e3e91f5645c1ab7d52	["22e50d7cc11ff8717f0c59e3e91f5645c1ab7d52","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.440Z
evt_32288cbe7d1b401091b2185f02b3e3c6	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_3a86555d6c08431bb46f219619a4428b	fact.received	git	2026-12-22T11:54:17.448Z	2026-12-22T11:54:17.455Z	git/commit:2637e4afd5230559227b4b24fd83b42c1754c597	["2637e4afd5230559227b4b24fd83b42c1754c597","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.455Z
evt_eb367e77ea7f4b73b82cd3bcbcb8c063	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_f2532fcde08b4d2cba93cb8eebae4337	fact.received	git	2026-12-22T11:54:17.465Z	2026-12-22T11:54:17.471Z	git/commit:01b7f5a0e3126d8ab0d98343e990caed645d12d9	["01b7f5a0e3126d8ab0d98343e990caed645d12d9","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.471Z
evt_6b6dce14d8db45e59eaabdf197cacb6b	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_66773cef12244474be0dd25f219c8b7f	fact.received	git	2026-12-22T11:54:17.479Z	2026-12-22T11:54:17.486Z	git/commit:f41653fca94ccb2d86f813bc5d32fa9f598e947d	["f41653fca94ccb2d86f813bc5d32fa9f598e947d","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.486Z
evt_f23f50ad9e064fd0aafe021002b4be7b	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d80f059ad6564ec49c79fea988608555	fact.received	git	2026-12-22T11:54:17.494Z	2026-12-22T11:54:17.500Z	git/commit:963a0600de6f479487fe619d39cc92fa75c6395a	["963a0600de6f479487fe619d39cc92fa75c6395a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.500Z
evt_fba6735e69354ff0aedee228400c5663	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_59f5dbede5964842b8c32bf0510eb1f0	fact.received	git	2026-12-22T11:54:17.507Z	2026-12-22T11:54:17.514Z	git/commit:489cb27b462d903c959c43a498f06bbb30f1317a	["489cb27b462d903c959c43a498f06bbb30f1317a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.514Z
evt_9d6164e8337c480fb9772da573a46941	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_603443a27fe4439588a11bc6716d856e	fact.received	git	2026-12-22T11:54:17.522Z	2026-12-22T11:54:17.528Z	git/commit:ec87e30af4b67aa15dc7e37796a1d54751a1958d	["ec87e30af4b67aa15dc7e37796a1d54751a1958d","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.528Z
evt_27bd4f53660d4a3ebfad0b2b349e336c	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_f9c1ad035ee94b92bfeae7532ca1ac2d	fact.received	git	2026-12-22T11:54:17.535Z	2026-12-22T11:54:17.542Z	git/commit:35e351126a3a4f28adcc6ca9c79d6fc92795059b	["35e351126a3a4f28adcc6ca9c79d6fc92795059b","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.542Z
evt_619b2f314e5542968ea5bd5e3079c4b4	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_bde1ce600b4044a6a8226e59e87f6c14	fact.received	git	2026-12-22T11:54:17.550Z	2026-12-22T11:54:17.556Z	git/commit:5c93c4d02e240dd2e5c1a5c30093829736ae4c5a	["5c93c4d02e240dd2e5c1a5c30093829736ae4c5a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.556Z
evt_ca62b1eb36ba4246b3220b24cece850e	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_5aa9475936f14f3d9c82b8bda02f325e	fact.received	git	2026-12-22T11:54:17.564Z	2026-12-22T11:54:17.571Z	git/commit:8806e62cea0ede9fb64b7c7d003feb43b5a243a1	["8806e62cea0ede9fb64b7c7d003feb43b5a243a1","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.571Z
evt_bfaa903fd97b41d0b2a29ea39d749a22	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_895860082160482993a57aaafc4802c5	fact.received	git	2026-12-22T11:54:17.579Z	2026-12-22T11:54:17.586Z	git/commit:123b371c3b398e39ee5be09d3f161fb0d505c1fd	["123b371c3b398e39ee5be09d3f161fb0d505c1fd","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.586Z
evt_16e8c914f87847d0859fd1c2f3e74de1	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_a21bb7b47e414dd7bbf8d7a83686a113	fact.received	git	2026-12-22T11:54:17.594Z	2026-12-22T11:54:17.600Z	git/commit:9fd2e9dc51c52cd24d666a4338733218a88484c5	["9fd2e9dc51c52cd24d666a4338733218a88484c5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.600Z
evt_3e62cc8d812d4afc9d388196baf59661	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_c63774f59ecc45b6875e80b22afdbb41	fact.received	git	2026-12-22T11:54:17.608Z	2026-12-22T11:54:17.615Z	git/commit:848e7b81b33ebf2d9a4d32a2dcc6c75907c93ce5	["848e7b81b33ebf2d9a4d32a2dcc6c75907c93ce5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.615Z
evt_3c8ccdbbbf60414883822fdedcda6759	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7c8306c9ee3546ceb88e02aa412ec3ff	fact.received	git	2026-12-22T11:54:17.623Z	2026-12-22T11:54:17.630Z	git/commit:22e5ef254face4de87194f62afc0eefb9fb51019	["22e5ef254face4de87194f62afc0eefb9fb51019","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.630Z
evt_b90262915e6645028cf8c534936087f6	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_eda4f3d7778649a7b2ec9f3b7cf61889	fact.received	git	2026-12-22T11:54:17.638Z	2026-12-22T11:54:17.646Z	git/commit:dd5a9a09d453510d9e8f031c30e9048ddff04a6e	["dd5a9a09d453510d9e8f031c30e9048ddff04a6e","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.646Z
evt_d7df49d2e8b241de8981322dcef832ef	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_977c64c893544b7ca35b4f467953a752	fact.received	git	2026-12-22T11:54:17.653Z	2026-12-22T11:54:17.660Z	git/commit:cd11f61668032736b768ef1fbdec6ff6653891d1	["cd11f61668032736b768ef1fbdec6ff6653891d1","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.660Z
evt_a14b9afe62a84bb08ff474a9723ddfcd	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_1b1f7ea9b9124a1e9416068878b5f285	fact.received	git	2026-12-22T11:54:17.668Z	2026-12-22T11:54:17.675Z	git/commit:050ab5be7f7655d6c441d40b8064e43c08c03511	["050ab5be7f7655d6c441d40b8064e43c08c03511","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.675Z
evt_c795c8272cc749b8a3a2384e972cf357	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_d33b3c5daa1b4168ab38ed0de0b36aaf	fact.received	git	2026-12-22T11:54:17.683Z	2026-12-22T11:54:17.690Z	git/commit:67cbfdd1b76c74df854439ba86783b18d9dd6e47	["67cbfdd1b76c74df854439ba86783b18d9dd6e47","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.690Z
evt_874624d5a53b46c0b6de0117328772b9	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_70a4d9d57d0c4d0b8b06d1ad490eda5d	fact.received	git	2026-12-22T11:54:17.698Z	2026-12-22T11:54:17.704Z	git/commit:169e77e84477f93fedd0c8a5454ee147cdde2193	["169e77e84477f93fedd0c8a5454ee147cdde2193","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.704Z
evt_e0921205d5cf4830bbac402af9583910	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_3fd52b4fe27c4c5eb389d79a161db23c	fact.received	git	2026-12-22T11:54:17.711Z	2026-12-22T11:54:17.717Z	git/commit:25a5083105bc07c6eb792d37b5335741fe7c8f5a	["25a5083105bc07c6eb792d37b5335741fe7c8f5a","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.717Z
evt_1bc65bc8598d4e609b14fdfa8ba116e2	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_16532ec2df5d40338b30887c3883b966	fact.received	git	2026-12-22T11:54:17.725Z	2026-12-22T11:54:17.731Z	git/commit:c8356ad8d8d5057c8188b8e18ad520cc5217ae2f	["c8356ad8d8d5057c8188b8e18ad520cc5217ae2f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.731Z
evt_385770067dd549d581a1d4f88fbe0c34	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_25dcca5d81c2461cb8c17a3e257ffa5c	fact.received	git	2026-12-22T11:54:17.739Z	2026-12-22T11:54:17.746Z	git/commit:be1ab0c1127bb2d15a052bf491b7fff0aac7d11d	["be1ab0c1127bb2d15a052bf491b7fff0aac7d11d","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.746Z
evt_45168cda12c24879901b86214184e0f3	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_157772b5b5624f678bd8c890814812b1	fact.received	git	2026-12-22T11:54:17.754Z	2026-12-22T11:54:17.762Z	git/commit:cfbf513b3ce6f63e5ba2ea0e9cfed42c973ca9be	["cfbf513b3ce6f63e5ba2ea0e9cfed42c973ca9be","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.762Z
evt_88eabeafac53466281d73373268d00fa	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_7c8b246f25f94a76a46ba5f2e841a1e9	fact.received	git	2026-12-22T11:54:17.770Z	2026-12-22T11:54:17.776Z	git/commit:d19de24c836da4527d978fd684c8915341c676a2	["d19de24c836da4527d978fd684c8915341c676a2","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.776Z
evt_8ccf604b9f254775a9fd7638ccfbac90	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_807b576b162b40af8204f797b5f119c4	fact.received	git	2026-12-22T11:54:17.785Z	2026-12-22T11:54:17.791Z	git/commit:aa518f40b0e9e048d864e9962266ca55d77f58fa	["aa518f40b0e9e048d864e9962266ca55d77f58fa","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.791Z
evt_34088a68715e4222906c2696390a520c	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_e8ea53d876d242119944924c68968e13	fact.received	git	2026-12-22T11:54:17.799Z	2026-12-22T11:54:17.806Z	git/commit:200fd4c135334b51fc751cf7d3b5eabc45152b1f	["200fd4c135334b51fc751cf7d3b5eabc45152b1f","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.806Z
evt_7feb9b4b4d55417886c17a63efacf63d	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_5ebde050d44741a7851149cd4753cb5f	fact.received	git	2026-12-22T11:54:17.814Z	2026-12-22T11:54:17.820Z	git/commit:da69820f67c5829c601cb095212306f065b540f0	["da69820f67c5829c601cb095212306f065b540f0","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.820Z
evt_3dd08c2691c74736847a14f7e3fa02ab	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_57394ce7b07c4d8d89655d4de7f9a805	fact.received	git	2026-12-22T11:54:17.828Z	2026-12-22T11:54:17.835Z	git/commit:b13f37ed1c7c5948b2b646ab38b222a8a4cfd023	["b13f37ed1c7c5948b2b646ab38b222a8a4cfd023","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.835Z
evt_0e58b4ba5774457c8fbae837a2ff3546	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_b690d8475780408086df0e3d40a88f33	fact.received	git	2026-12-22T11:54:17.843Z	2026-12-22T11:54:17.850Z	git/commit:4aad40b5fd2a815c9d8efed43e43b5b68cf045cd	["4aad40b5fd2a815c9d8efed43e43b5b68cf045cd","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.850Z
evt_3f6ca1a315494f268b9a3d55e8c68064	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_5dc5e0b416fa4aa59ab05db4dde9b905	fact.received	git	2026-12-22T11:54:17.858Z	2026-12-22T11:54:17.865Z	git/commit:cf7a0f3a8a524c29eb813f08d0a76d4e923d90c5	["cf7a0f3a8a524c29eb813f08d0a76d4e923d90c5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.865Z
evt_02dce723633c4a89adc4b86cf4c4dd51	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_c40ce06a5efa478f9ac3577435e895b5	fact.received	git	2026-12-22T11:54:17.873Z	2026-12-22T11:54:17.880Z	git/commit:76495764c099836929405a0b9c2b452950767f07	["76495764c099836929405a0b9c2b452950767f07","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.880Z
evt_fd4f3b6df9554275b788a9c4b062c9d1	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_a288baca1a964a6e8dabb3e7626ee7b6	fact.received	git	2026-12-22T11:54:17.889Z	2026-12-22T11:54:17.896Z	git/commit:a7447afa6ae7d137cc681bab1e36db9b19120ba1	["a7447afa6ae7d137cc681bab1e36db9b19120ba1","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.896Z
evt_1a11be4d76ff44469ea7cd04b50b0958	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_8114cecfb7104dd1b913c82fed74f9b8	fact.received	git	2026-12-22T11:54:17.904Z	2026-12-22T11:54:17.910Z	git/commit:75d6f043e68be1aabc1670f17815767830158066	["75d6f043e68be1aabc1670f17815767830158066","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.910Z
evt_df76ec551ce44b71b4dd8581685f6610	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_6c2771d0f987422ea99db9dfe30f0298	fact.received	git	2026-12-22T11:54:17.918Z	2026-12-22T11:54:17.924Z	git/commit:d829b8239c67aaa665f663b8a6e387a0c55ab894	["d829b8239c67aaa665f663b8a6e387a0c55ab894","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.924Z
evt_2384172ba2fb4baa9ba7a8e09c5492b5	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_a78ec2e4e6004f32adec31118175d00b	fact.received	git	2026-12-22T11:54:17.932Z	2026-12-22T11:54:17.938Z	git/commit:1a5adfa9b7865e592a4c329d901f1997ea978607	["1a5adfa9b7865e592a4c329d901f1997ea978607","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.938Z
evt_f2afd277dbcb4b5da5d25d1850726d90	prj_1a36171822df45cd845e51349a3802e1	external_fact	fact_e8e1ea522adb43a88a27fd8a125535d2	fact.received	git	2026-12-22T11:54:17.946Z	2026-12-22T11:54:17.953Z	git/commit:20a4ff3ff41ab453eeec130c2a936d3a85e0add5	["20a4ff3ff41ab453eeec130c2a936d3a85e0add5","repo_b2b48ad72a394838b5ff1254ab1938e6"]	2026-12-22T11:54:17.953Z
evt_3e7e362c703047b884f0bdd409eb214b	prj_1a36171822df45cd845e51349a3802e1	project_repository	repo_b2b48ad72a394838b5ff1254ab1938e6	repository.synced	git	2026-12-22T11:54:17.961Z	2026-12-22T11:54:17.968Z	master: +200 / 已存在 0	["48c159f291b391f8bd6128139228f2714cecfb1a","git@192.168.0.60:TzxHydro/skby2.git"]	2026-12-22T11:54:17.968Z
evt_6f7315bb2fcd4b8aa6965536c8ef08df	prj_self_superagentpluscloud	task	task_dd4b1cd23a6e4f7f91d28663b8559996	claim.expired	act_self_dev	2026-12-23T01:31:59.348Z	2026-12-23T01:31:59.350Z	lease_expired	["clm_ef2ab6220d6246848416242b5a75014f"]	2026-12-23T01:31:59.350Z
evt_540aca40199444bc900167a868e2ddb6	prj_self_superagentpluscloud	task	task_0195fa9782134060aeadf6cdbdeb0797	claim.expired	act_self_dev	2026-12-23T01:31:59.351Z	2026-12-23T01:31:59.351Z	lease_expired	["clm_d56869257d824caa8eda5d120b8f6e6d"]	2026-12-23T01:31:59.351Z
evt_ad8adcd7b9d24a2ab6240631182cd3a4	prj_self_superagentpluscloud	task	task_ad7c4ac53cd54d8a9a3f1f83e153306a	claim.expired	act_self_dev	2026-12-23T01:31:59.352Z	2026-12-23T01:31:59.352Z	lease_expired	["clm_abf5841df9b94da29798bd8e3f78ed5c"]	2026-12-23T01:31:59.352Z
evt_c4c1a11c590840148bda90304df0dd17	prj_self_superagentpluscloud	task	task_c181e44a9d36428580e7a95a1c177d56	claim.expired	act_self_dev	2026-12-23T01:31:59.352Z	2026-12-23T01:31:59.353Z	lease_expired	["clm_8aa566fc44264e8d8a642c7a82299ab7"]	2026-12-23T01:31:59.353Z
evt_edf128ae8795445c8043a35e3ac4a158	prj_self_superagentpluscloud	task	task_50e2eec720374bb49a1949aa79766a61	claim.expired	act_self_dev	2026-12-23T01:31:59.353Z	2026-12-23T01:31:59.353Z	lease_expired	["clm_102cc14a56ae4608a3660b3d807815c0"]	2026-12-23T01:31:59.353Z
evt_f4e8d3e0fe7f4763bc022a54efa785fe	prj_self_superagentpluscloud	task	task_247ec58cb0244a80b4c61a94012d69bb	claim.expired	act_self_dev	2026-12-23T01:31:59.353Z	2026-12-23T01:31:59.353Z	lease_expired	["clm_0fa7047d886049089c4cff7d2da7c0df"]	2026-12-23T01:31:59.353Z
evt_cd125f703722422dae4f4b001d19bb3c	prj_self_superagentpluscloud	task	task_c262dcbb69ec4f24a29dab6703b100e7	claim.expired	act_self_dev	2026-12-23T01:31:59.353Z	2026-12-23T01:31:59.354Z	lease_expired	["clm_e43f1ee19ccc4f5ab79f4ab1f4e9778c"]	2026-12-23T01:31:59.354Z
evt_5838857486ac497b879cdd3f5816062d	prj_self_superagentpluscloud	task	task_e273d2db2ed5426a867393710c930e8d	claim.expired	act_self_dev	2026-12-23T01:31:59.354Z	2026-12-23T01:31:59.354Z	lease_expired	["clm_4ef609ada924476e9cf45d42855e6db5"]	2026-12-23T01:31:59.354Z
evt_041df94041344756acc8b041813474a4	prj_self_superagentpluscloud	task	task_5131dc1fa7114f358920dc0c88aaf2eb	claim.expired	act_self_dev	2026-12-23T01:31:59.354Z	2026-12-23T01:31:59.354Z	lease_expired	["clm_1880e5748f4a4826868566074b35e7e7"]	2026-12-23T01:31:59.354Z
evt_b560101ced424704ba9ae839d73602b5	prj_self_superagentpluscloud	task	task_f9b6f46659ef40d3977cb0a0f3682a9b	claim.expired	act_self_dev	2026-12-23T01:31:59.354Z	2026-12-23T01:31:59.355Z	lease_expired	["clm_8b80075199084e8d9bb8ac3848dffa16"]	2026-12-23T01:31:59.355Z
evt_4a469286b63d4752a1ba1f1104ed9438	prj_self_superagentpluscloud	task	task_f22b543d65594d0c97705ec24eecfc3a	claim.expired	act_self_dev	2026-12-23T01:31:59.355Z	2026-12-23T01:31:59.355Z	lease_expired	["clm_497073ceec074f3e86076e4d75fb8c79"]	2026-12-23T01:31:59.355Z
evt_1d229d5d1ae44bab9c077671680c1f7d	prj_self_superagentpluscloud	task	task_e2ffb71e9f7b41e9902b7b5326be41a5	claim.expired	act_self_dev	2026-12-23T01:31:59.355Z	2026-12-23T01:31:59.355Z	lease_expired	["clm_3975e9048c6c49fbbe628397c9667204"]	2026-12-23T01:31:59.355Z
evt_32984d395a654225af38b96aea4423cc	prj_self_superagentpluscloud	task	task_0a5e97bffc6f45c5bdc0f929bc201857	claim.expired	act_self_dev	2026-12-23T01:31:59.355Z	2026-12-23T01:31:59.356Z	lease_expired	["clm_20ceef6a80b1481cb1e41493a3b7965b"]	2026-12-23T01:31:59.356Z
evt_505f1ecfd3a14185b83b98a30d337fe4	prj_self_superagentpluscloud	task	task_5eaaf2e36338437ba5fb75d2d27ca83b	claim.expired	act_self_dev	2026-12-23T01:31:59.356Z	2026-12-23T01:31:59.356Z	lease_expired	["clm_6d9352e9f4f0454ebb91fc08fb3926a1"]	2026-12-23T01:31:59.356Z
evt_a68bad0abd614c69abd1989350acd825	prj_self_superagentpluscloud	task	task_4443885233ae4c6abe21e20faf2597c8	claim.expired	act_self_dev	2026-12-23T01:31:59.356Z	2026-12-23T01:31:59.356Z	lease_expired	["clm_4eb7bb7f1b194164942a9ccb5c820926"]	2026-12-23T01:31:59.356Z
evt_210a6fa97a544338ab2f16ca21782047	prj_self_superagentpluscloud	task	task_08fbd33d35724c98838d8363215b2196	claim.expired	act_self_dev	2026-12-23T01:31:59.356Z	2026-12-23T01:31:59.356Z	lease_expired	["clm_a8934f0309da415381f13da4179ad1db"]	2026-12-23T01:31:59.356Z
evt_ce4d9e52976e455eac669d41649c68c4	prj_self_superagentpluscloud	task	task_c12193c60d9448efa1e93a1aa3f4580e	claim.expired	act_self_dev	2026-12-23T01:31:59.356Z	2026-12-23T01:31:59.357Z	lease_expired	["clm_4e24c41c15d641efa4caf531933daff7"]	2026-12-23T01:31:59.357Z
evt_c2727f8750a84db18be59d61a7d994d1	prj_self_superagentpluscloud	task	task_7af645c766644f42a1f916ad2e52fb8d	claim.expired	act_self_dev	2026-12-23T01:31:59.357Z	2026-12-23T01:31:59.357Z	lease_expired	["clm_74ffa939d723400281c8547932ce3a1f"]	2026-12-23T01:31:59.357Z
evt_2f07af23810a425198bc67dc5b2b8ce9	prj_self_superagentpluscloud	task	task_ff2b7b44daf94000b86d7c7b69654f07	claim.expired	act_self_dev	2026-12-23T01:31:59.357Z	2026-12-23T01:31:59.357Z	lease_expired	["clm_b5475ff8d82a4dc1a6046b64fe17e9e5"]	2026-12-23T01:31:59.357Z
evt_c7ffe36b705d416d92714aa5aeb12554	prj_self_superagentpluscloud	task	task_f0b4d3ad1cea468ea5adab8d59b61b26	claim.expired	act_self_dev	2026-12-23T01:31:59.357Z	2026-12-23T01:31:59.358Z	lease_expired	["clm_2c72b46921a94c42b8d71f6a40eaeacc"]	2026-12-23T01:31:59.358Z
evt_5840852d7ed44c80bf24e2630c16d539	prj_self_superagentpluscloud	task	task_1bc2557a687b4ef48a740c62084b2af0	claim.expired	act_self_dev	2026-12-23T01:31:59.358Z	2026-12-23T01:31:59.358Z	lease_expired	["clm_2895fe33afb24ababf531ecac52fff9f"]	2026-12-23T01:31:59.358Z
evt_28189d42fe3e4b93881e255a1aa8de11	prj_self_superagentpluscloud	task	task_3e4a089f6075450fb23f1c51adf3a4b5	claim.expired	act_self_dev	2026-12-23T01:31:59.358Z	2026-12-23T01:31:59.358Z	lease_expired	["clm_cceadf40978f48afa010f532f5862613"]	2026-12-23T01:31:59.358Z
evt_4e85dae9ab4f44849c1ec233ff3443bc	prj_self_superagentpluscloud	task	task_387fcd1ffd1f4848ba4f40b84e852377	claim.expired	act_self_dev	2026-12-23T01:31:59.358Z	2026-12-23T01:31:59.358Z	lease_expired	["clm_0288c1fffc7e4b049d0381eaa6123e01"]	2026-12-23T01:31:59.358Z
evt_79d581f9c0464fb3809621ca3670cc79	prj_1a36171822df45cd845e51349a3802e1	requirement	req_c2026f9485b24d50a85cc50f3b65d098	requirement.submitted	\N	2026-12-23T03:08:20.952Z	2026-12-23T03:08:20.961Z	\N	[]	2026-12-23T03:08:20.961Z
evt_4c087c31afba45249359da9b841f207a	prj_1a36171822df45cd845e51349a3802e1	project_member	act_dfb5615e3dd1422ea1fe7499d7eb04f5	member.added	act_3f97270547c6444693cfab5e6d566a37	2026-12-23T03:08:20.979Z	2026-12-23T03:08:20.986Z	角色：contributor	["act_dfb5615e3dd1422ea1fe7499d7eb04f5"]	2026-12-23T03:08:20.986Z
evt_f6ce33abdcec485f82824eb5ef2efa28	prj_1a36171822df45cd845e51349a3802e1	requirement	req_452ff783b25043a5b5fca7551613a2a1	requirement.submitted	\N	2026-12-23T03:08:20.994Z	2026-12-23T03:08:21.002Z	\N	[]	2026-12-23T03:08:21.002Z
evt_0e5ad610a278425c8b15420e21336883	prj_1a36171822df45cd845e51349a3802e1	project_member	act_dfb5615e3dd1422ea1fe7499d7eb04f5	project_member.removed	act_3f97270547c6444693cfab5e6d566a37	2026-12-23T03:08:21.025Z	2026-12-23T03:08:21.025Z	移除项目成员	["act_dfb5615e3dd1422ea1fe7499d7eb04f5"]	2026-12-23T03:08:21.025Z
evt_d2b35e895f9f4d559c595e05e9a500c1	prj_1a36171822df45cd845e51349a3802e1	project_member	act_91fe81ccd31a4329b1b136d1ab39c611	member.added	act_3f97270547c6444693cfab5e6d566a37	2026-12-23T03:08:51.158Z	2026-12-23T03:08:51.165Z	角色：contributor	["act_91fe81ccd31a4329b1b136d1ab39c611"]	2026-12-23T03:08:51.165Z
evt_5abf9961abb24bf286e0cf4046c4c60a	prj_1a36171822df45cd845e51349a3802e1	requirement	req_fb74004973e944c08f0fce00205db70f	requirement.submitted	\N	2026-12-23T03:08:51.183Z	2026-12-23T03:08:51.190Z	\N	[]	2026-12-23T03:08:51.190Z
evt_22716228fb3e4ac9a699408bf480d127	prj_1a36171822df45cd845e51349a3802e1	project_member	act_91fe81ccd31a4329b1b136d1ab39c611	project_member.removed	act_3f97270547c6444693cfab5e6d566a37	2026-12-23T03:08:51.214Z	2026-12-23T03:08:51.214Z	移除项目成员	["act_91fe81ccd31a4329b1b136d1ab39c611"]	2026-12-23T03:08:51.214Z
evt_e93e9d6c2d754171beaa8e4938b4baf4	prj_1a36171822df45cd845e51349a3802e1	project_member	act_841947fa40ed46809e04cbfd4763bf8c	member.added	act_3f97270547c6444693cfab5e6d566a37	2026-12-23T09:51:17.689Z	2026-12-23T09:51:17.699Z	角色：owner, direction	["act_841947fa40ed46809e04cbfd4763bf8c"]	2026-12-23T09:51:17.699Z
evt_eedf8aa2ab384467ae77fd1cfc0b769f	prj_1a36171822df45cd845e51349a3802e1	project_member	act_e7ba4baf9b5f484c92ae64b3f294938f	member.added	act_3f97270547c6444693cfab5e6d566a37	2026-12-23T10:19:05.331Z	2026-12-23T10:19:05.339Z	角色：owner	["act_e7ba4baf9b5f484c92ae64b3f294938f"]	2026-12-23T10:19:05.339Z
evt_e1b9ee1d025d45aaab2c25ea54f1b051	prj_1a36171822df45cd845e51349a3802e1	project_member	act_599e718286f04a5e8ba99a98f7e451a4	member.added	act_3f97270547c6444693cfab5e6d566a37	2026-12-23T10:19:05.361Z	2026-12-23T10:19:05.370Z	角色：owner	["act_599e718286f04a5e8ba99a98f7e451a4"]	2026-12-23T10:19:05.370Z
evt_1634953fd46e4bb9b17cca58e27d2666	prj_1a36171822df45cd845e51349a3802e1	project_member	act_101a8394cfdf434a9d60b0f1592ff834	member.added	act_3f97270547c6444693cfab5e6d566a37	2026-12-23T10:19:30.676Z	2026-12-23T10:19:30.685Z	角色：owner	["act_101a8394cfdf434a9d60b0f1592ff834"]	2026-12-23T10:19:30.685Z
evt_e98a870fd4244b86ab5410d710644fda	prj_1a36171822df45cd845e51349a3802e1	requirement	req_941ca4d23e6e4bf98a84bfefe28b2bef	requirement.submitted	\N	2026-12-23T10:25:48.972Z	2026-12-23T10:25:48.982Z	\N	[]	2026-12-23T10:25:48.982Z
evt_67816596088e4c7bae8c25e9e1fe1597	prj_1a36171822df45cd845e51349a3802e1	requirement	req_cf274659eb6845c996a98acb98c8f7db	requirement.submitted	\N	2026-12-23T10:29:54.377Z	2026-12-23T10:29:54.395Z	\N	[]	2026-12-23T10:29:54.395Z
evt_200e286cff904edf8401faa3407a116b	prj_1a36171822df45cd845e51349a3802e1	requirement	req_c2026f9485b24d50a85cc50f3b65d098	requirement.updated	admin	2026-12-23T11:57:55.224Z	2026-12-23T11:57:55.224Z	1	["req_c2026f9485b24d50a85cc50f3b65d098"]	2026-12-23T11:57:55.224Z
evt_d3c282c2d21c4425a6a2b59bce1d1713	prj_1a36171822df45cd845e51349a3802e1	decision	dec_0ff97add70704e788381c20833f74662	decision.confirmed	admin	2026-12-23T11:57:55.208Z	2026-12-23T11:57:55.233Z	1	["req_c2026f9485b24d50a85cc50f3b65d098"]	2026-12-23T11:57:55.233Z
evt_72bd2d7a75c54b3494cacf25c9f1d9f5	prj_1a36171822df45cd845e51349a3802e1	requirement	req_452ff783b25043a5b5fca7551613a2a1	requirement.updated	admin	2026-12-23T11:57:57.861Z	2026-12-23T11:57:57.861Z	1	["req_452ff783b25043a5b5fca7551613a2a1"]	2026-12-23T11:57:57.861Z
evt_1461b24f64634ebdbe3d72127a5e27e2	prj_1a36171822df45cd845e51349a3802e1	decision	dec_d969a2fdf57c4e71adbd610e4db14374	decision.confirmed	admin	2026-12-23T11:57:57.843Z	2026-12-23T11:57:57.870Z	1	["req_452ff783b25043a5b5fca7551613a2a1"]	2026-12-23T11:57:57.870Z
evt_0cb6568bcaa546888b1e990eda8aa050	prj_1a36171822df45cd845e51349a3802e1	requirement	req_fb74004973e944c08f0fce00205db70f	requirement.updated	admin	2026-12-23T11:58:00.110Z	2026-12-23T11:58:00.110Z	1	["req_fb74004973e944c08f0fce00205db70f"]	2026-12-23T11:58:00.110Z
evt_b547ced005cf44f8801e7308da1a0ff1	prj_1a36171822df45cd845e51349a3802e1	decision	dec_ce6a090166354335ad2545ba96e9d0dc	decision.confirmed	admin	2026-12-23T11:58:00.095Z	2026-12-23T11:58:00.118Z	1	["req_fb74004973e944c08f0fce00205db70f"]	2026-12-23T11:58:00.118Z
evt_4d1606b8e9b040898d0cf8c834ce5cc0	prj_1a36171822df45cd845e51349a3802e1	artifact	art_662cadc326f74a53bf8945da7fa23ba9	artifact.created	skby2-api-import	2026-12-23T12:07:44.905Z	2026-12-23T12:07:44.913Z	创建制品：ai（ai.py） v1	[]	2026-12-23T12:07:44.913Z
evt_928d50dc9db348b59e122c97df6e6b8c	prj_1a36171822df45cd845e51349a3802e1	artifact	art_99b7f5bf910948edb98041e259a34062	artifact.created	skby2-api-import	2026-12-23T12:07:44.926Z	2026-12-23T12:07:44.933Z	创建制品：base_data（base_data.py） v1	[]	2026-12-23T12:07:44.933Z
evt_719ff18c812045d19144cafadd59e5db	prj_1a36171822df45cd845e51349a3802e1	artifact	art_b1b8191816244b89aa28aa2f47bfbf1a	artifact.created	skby2-api-import	2026-12-23T12:07:44.943Z	2026-12-23T12:07:44.949Z	创建制品：CalcPlan（calc_plan.py） v1	[]	2026-12-23T12:07:44.949Z
evt_10999be42cef48d8b5c35f17d628c7a4	prj_1a36171822df45cd845e51349a3802e1	artifact	art_db4edb14f9a74f33a3f359c00b08ed19	artifact.created	skby2-api-import	2026-12-23T12:07:44.958Z	2026-12-23T12:07:44.965Z	创建制品：CalcRegion（calc_region.py） v1	[]	2026-12-23T12:07:44.965Z
evt_c7edf662ad774870ac61aef81fa66d7b	prj_1a36171822df45cd845e51349a3802e1	artifact	art_a457c9a19cfb4c2ea468a5dd7d5c72c5	artifact.created	skby2-api-import	2026-12-23T12:07:44.974Z	2026-12-23T12:07:44.980Z	创建制品：CalcResults（calc_results.py） v1	[]	2026-12-23T12:07:44.980Z
evt_61d5cc14b2e147fb8f101614a8669d18	prj_1a36171822df45cd845e51349a3802e1	artifact	art_7c2710fb7b044616b3df510bc7a183df	artifact.created	skby2-api-import	2026-12-23T12:07:44.990Z	2026-12-23T12:07:44.996Z	创建制品：CalcUnits（calc_unit.py） v1	[]	2026-12-23T12:07:44.996Z
evt_794b136e9abc458d894a75177add8934	prj_1a36171822df45cd845e51349a3802e1	artifact	art_f3276c8784604181857cd7f8773d06fa	artifact.created	skby2-api-import	2026-12-23T12:07:45.005Z	2026-12-23T12:07:45.013Z	创建制品：Calibration（calc_unit_calib.py） v1	[]	2026-12-23T12:07:45.013Z
evt_ec37f6ee6c344d3789c895976fde4d62	prj_1a36171822df45cd845e51349a3802e1	artifact	art_6ba9513934c946fc8ffb751123adee7a	artifact.created	skby2-api-import	2026-12-23T12:07:45.022Z	2026-12-23T12:07:45.029Z	创建制品：Diagram（calc_unit_diagram.py） v1	[]	2026-12-23T12:07:45.029Z
evt_fff9110857044f648c7e97ff4a5a02f5	prj_1a36171822df45cd845e51349a3802e1	artifact	art_5408b7d3c32f4870a1fa47e401bedfa2	artifact.created	skby2-api-import	2026-12-23T12:07:45.054Z	2026-12-23T12:07:45.061Z	创建制品：calc_unit_shp_import（calc_unit_shp_import.py） v1	[]	2026-12-23T12:07:45.061Z
evt_1b69b9e87d9e46edb5261ac5bb005ddb	prj_1a36171822df45cd845e51349a3802e1	artifact	art_a54c65e9fa8f4bcaa3777e2d5123423f	artifact.created	skby2-api-import	2026-12-23T12:07:45.070Z	2026-12-23T12:07:45.077Z	创建制品：VirtualTable（calc_unit_vt.py） v1	[]	2026-12-23T12:07:45.077Z
evt_698daaf5b1c24f86b0463413e9d90eba	prj_1a36171822df45cd845e51349a3802e1	artifact	art_b67bf7bc419c4629b1da98b316576a5f	artifact.created	skby2-api-import	2026-12-23T12:07:45.086Z	2026-12-23T12:07:45.093Z	创建制品：calibration（calibration.py） v1	[]	2026-12-23T12:07:45.093Z
evt_92765a6a40f04e17b69eb27c4065fa31	prj_1a36171822df45cd845e51349a3802e1	artifact	art_b822da594eb34bc7b3a37ab72fd9cf96	artifact.created	skby2-api-import	2026-12-23T12:07:45.102Z	2026-12-23T12:07:45.109Z	创建制品：Core（core.py） v1	[]	2026-12-23T12:07:45.109Z
evt_33130c5519914fc79b3e0cc7ff926b87	prj_1a36171822df45cd845e51349a3802e1	artifact	art_3a4498b21cd64c81afac79be7b385095	artifact.created	skby2-api-import	2026-12-23T12:07:45.118Z	2026-12-23T12:07:45.126Z	创建制品：数据诊断（data_diag.py） v1	[]	2026-12-23T12:07:45.126Z
evt_c637d6fd1012405aa5f5f25b2d322705	prj_1a36171822df45cd845e51349a3802e1	artifact	art_0dd9940bb7f74aa3b52be9961362adc6	artifact.created	skby2-api-import	2026-12-23T12:07:45.134Z	2026-12-23T12:07:45.142Z	创建制品：数据导入导出（data_io.py） v1	[]	2026-12-23T12:07:45.142Z
evt_32a278143c9a4127bcaa173d3c46f334	prj_1a36171822df45cd845e51349a3802e1	artifact	art_dd183bd5f7014489afdb7af92ed3b512	artifact.created	skby2-api-import	2026-12-23T12:07:45.150Z	2026-12-23T12:07:45.157Z	创建制品：数据管理（data_mgmt.py） v1	[]	2026-12-23T12:07:45.157Z
evt_a3e9bbf8804042d8ad8820a00ab063fa	prj_1a36171822df45cd845e51349a3802e1	artifact	art_02884523cd424d4da0528b810b6a39c0	artifact.created	skby2-api-import	2026-12-23T12:07:45.167Z	2026-12-23T12:07:45.174Z	创建制品：数据工具（data_tools.py） v1	[]	2026-12-23T12:07:45.174Z
evt_a398ae2379134163a84f103cf08fb0ab	prj_1a36171822df45cd845e51349a3802e1	artifact	art_04d387be62424de18455a0192bf54c0c	artifact.created	skby2-api-import	2026-12-23T12:07:45.183Z	2026-12-23T12:07:45.190Z	创建制品：DesignFlood（design_flood.py） v1	[]	2026-12-23T12:07:45.190Z
evt_65b17e4039cb4f08a2f595b2b27db9fc	prj_1a36171822df45cd845e51349a3802e1	artifact	art_4bef770a9bb7418b98249e7c95dd2ce7	artifact.created	skby2-api-import	2026-12-23T12:07:45.199Z	2026-12-23T12:07:45.206Z	创建制品：数据诊断 · 插件（diag_plugins.py） v1	[]	2026-12-23T12:07:45.206Z
evt_9ab47f5297174a1e974dc3ae62c0f27f	prj_1a36171822df45cd845e51349a3802e1	artifact	art_76f5a239c2bf4b0791c2c418ede9a912	artifact.created	skby2-api-import	2026-12-23T12:07:45.215Z	2026-12-23T12:07:45.222Z	创建制品：Engineering（engineering.py） v1	[]	2026-12-23T12:07:45.222Z
evt_8e4ffea7600544e3aff12cc0f32eb64a	prj_1a36171822df45cd845e51349a3802e1	artifact	art_45476359ef3e499aa0e925e502832157	artifact.created	skby2-api-import	2026-12-23T12:07:45.231Z	2026-12-23T12:07:45.237Z	创建制品：Geo（geo.py） v1	[]	2026-12-23T12:07:45.237Z
evt_c1bde7edb484419892c3ab45ef98ef63	prj_1a36171822df45cd845e51349a3802e1	artifact	art_7a266afafc374112a00dd6b0833504f0	artifact.created	skby2-api-import	2026-12-23T12:07:45.246Z	2026-12-23T12:07:45.253Z	创建制品：时空变源集成（integration.py） v1	[]	2026-12-23T12:07:45.253Z
evt_df8840e4b98346799559cae5078f0d86	prj_1a36171822df45cd845e51349a3802e1	artifact	art_d3d5faab7b5e408c851d390e86366fb2	artifact.created	skby2-api-import	2026-12-23T12:07:45.262Z	2026-12-23T12:07:45.269Z	创建制品：layers（layers.py） v1	[]	2026-12-23T12:07:45.269Z
evt_f97d5baaca724e829f4fe5d6d6c99a9f	prj_1a36171822df45cd845e51349a3802e1	artifact	art_d26dcce5e9e349dd8faccc443ee8e329	artifact.created	skby2-api-import	2026-12-23T12:07:45.278Z	2026-12-23T12:07:45.285Z	创建制品：Maintenance（maintenance.py） v1	[]	2026-12-23T12:07:45.285Z
evt_3d68cb60bfe4463594add95c8d98f515	prj_1a36171822df45cd845e51349a3802e1	artifact	art_0e01e0332a14405591a1d9530545365a	artifact.created	skby2-api-import	2026-12-23T12:07:45.295Z	2026-12-23T12:07:45.302Z	创建制品：MapLayers（map_layers.py） v1	[]	2026-12-23T12:07:45.302Z
evt_f98a4c0c69e84046892d27a3cc661020	prj_1a36171822df45cd845e51349a3802e1	artifact	art_d4804513910e417a84351d259346bd5e	artifact.created	skby2-api-import	2026-12-23T12:07:45.310Z	2026-12-23T12:07:45.317Z	创建制品：ModelIO（model_io.py） v1	[]	2026-12-23T12:07:45.317Z
evt_ff09c9d603f74231868a0be00752b953	prj_1a36171822df45cd845e51349a3802e1	artifact	art_526df530bc0a43ee948d6d57edbbb571	artifact.created	skby2-api-import	2026-12-23T12:07:45.326Z	2026-12-23T12:07:45.333Z	创建制品：param_schema（param_schema.py） v1	[]	2026-12-23T12:07:45.333Z
evt_3ae43a99fac34e028af594babf79e8d3	prj_1a36171822df45cd845e51349a3802e1	artifact	art_0ecb337e4595463381304c6071fd369e	artifact.created	skby2-api-import	2026-12-23T12:07:45.342Z	2026-12-23T12:07:45.349Z	创建制品：PlansV2（plans_v2.py） v1	[]	2026-12-23T12:07:45.349Z
evt_8a4d838902e643ad8f43ed523fc2c8b7	prj_1a36171822df45cd845e51349a3802e1	artifact	art_73e2548a087d4a79a8c14ee9f926286a	artifact.created	skby2-api-import	2026-12-23T12:07:45.358Z	2026-12-23T12:07:45.364Z	创建制品：rainfall_calc（rainfall_calc.py） v1	[]	2026-12-23T12:07:45.364Z
evt_f0c33c352e8044c595ae17b98382de52	prj_1a36171822df45cd845e51349a3802e1	artifact	art_2ab56f1ccbb8426ab35e0256a6151d2e	artifact.created	skby2-api-import	2026-12-23T12:07:45.374Z	2026-12-23T12:07:45.380Z	创建制品：RatingCurve（rating_curve.py） v1	[]	2026-12-23T12:07:45.380Z
evt_bdb57e9e6a104362afef0b70769b4c14	prj_1a36171822df45cd845e51349a3802e1	artifact	art_459bc549fd774647b073ad7c7810f0f3	artifact.created	skby2-api-import	2026-12-23T12:07:45.389Z	2026-12-23T12:07:45.395Z	创建制品：ResObs（resobs.py） v1	[]	2026-12-23T12:07:45.395Z
evt_576bff129ef646859ab1c432e8ee5794	prj_1a36171822df45cd845e51349a3802e1	artifact	art_79166b4a66a8484ba88eb100bd907d16	artifact.created	skby2-api-import	2026-12-23T12:07:45.405Z	2026-12-23T12:07:45.411Z	创建制品：ResultsV2（results_v2.py） v1	[]	2026-12-23T12:07:45.411Z
evt_d5be0da24ac2431f91ca517fbd3346fc	prj_1a36171822df45cd845e51349a3802e1	artifact	art_b24538cdb9104b8b9aa290f9062d4a29	artifact.created	skby2-api-import	2026-12-23T12:07:45.420Z	2026-12-23T12:07:45.427Z	创建制品：river_map（river_map.py） v1	[]	2026-12-23T12:07:45.427Z
evt_8381af639f5947809f7a1ed9d8c0de22	prj_1a36171822df45cd845e51349a3802e1	artifact	art_fb05d368b466410f97478a8cdbf520b4	artifact.created	skby2-api-import	2026-12-23T12:07:45.436Z	2026-12-23T12:07:45.442Z	创建制品：scenario（scenario.py） v1	[]	2026-12-23T12:07:45.442Z
evt_fa9349ba34654c0f9d26a93f186ca3a8	prj_1a36171822df45cd845e51349a3802e1	artifact	art_9df629e72c194ba799c9d35bdb321c90	artifact.created	skby2-api-import	2026-12-23T12:07:45.451Z	2026-12-23T12:07:45.457Z	创建制品：sensitivity（sensitivity.py） v1	[]	2026-12-23T12:07:45.457Z
evt_846b3b1a19144a56bdab22f1f1c577ab	prj_1a36171822df45cd845e51349a3802e1	artifact	art_b3d0a230b1cf454c9112f2f2392e854f	artifact.created	skby2-api-import	2026-12-23T12:07:45.467Z	2026-12-23T12:07:45.473Z	创建制品：simu_task（simu_task.py） v1	[]	2026-12-23T12:07:45.473Z
evt_0aa687d8a25f469ba77342f874eedc73	prj_1a36171822df45cd845e51349a3802e1	artifact	art_009d98bddeca46a49e8e13f93d46cd86	artifact.created	skby2-api-import	2026-12-23T12:07:45.482Z	2026-12-23T12:07:45.488Z	创建制品：Stations（stations.py） v1	[]	2026-12-23T12:07:45.488Z
evt_b28288d64efe4b0fa43070cc77395947	prj_1a36171822df45cd845e51349a3802e1	artifact	art_728446856e554f5889a86c72f9d37346	artifact.created	skby2-api-import	2026-12-23T12:07:45.497Z	2026-12-23T12:07:45.505Z	创建制品：VectorTiles（tiles.py） v1	[]	2026-12-23T12:07:45.505Z
evt_92d2208b9e2c4b55812fa2bd08f2fbba	prj_1a36171822df45cd845e51349a3802e1	artifact	art_7fd25d376a6c4d93b9916c8750094ba1	artifact.created	skby2-api-import	2026-12-23T12:07:45.514Z	2026-12-23T12:07:45.522Z	创建制品：Tools（tools.py） v1	[]	2026-12-23T12:07:45.522Z
evt_d81761ca47d5403896fb2f665d9659ec	prj_1a36171822df45cd845e51349a3802e1	artifact	art_7e18e4e2e7c94fc1b7c42dbe50ecc423	artifact.created	skby2-api-import	2026-12-23T12:07:45.530Z	2026-12-23T12:07:45.540Z	创建制品：Topology（topology.py） v1	[]	2026-12-23T12:07:45.540Z
evt_26ff81d7862a45b084e0bf525328bd8a	prj_1a36171822df45cd845e51349a3802e1	artifact	art_5ec0843739d0414c91ec50681241d6a3	artifact.created	skby2-api-import	2026-12-23T12:07:45.550Z	2026-12-23T12:07:45.558Z	创建制品：单元运维（unitops.py） v1	[]	2026-12-23T12:07:45.558Z
evt_20e2acb019264e74bd5abd09b79a7c11	prj_1a36171822df45cd845e51349a3802e1	artifact	art_c2f3d78e8ef441128a2d7e230511e126	artifact.created	skby2-api-import	2026-12-23T12:07:45.567Z	2026-12-23T12:07:45.575Z	创建制品：计算失败检查（unit_check.py） v1	[]	2026-12-23T12:07:45.575Z
evt_3780c784be4a45c7b63e766d8601b8c8	prj_1a36171822df45cd845e51349a3802e1	artifact	art_f38aaaaa9d0a4b88ba316f4efba0cb16	artifact.created	skby2-api-import	2026-12-23T12:07:45.583Z	2026-12-23T12:07:45.590Z	创建制品：WATA（wata.py） v1	[]	2026-12-23T12:07:45.590Z
evt_e8110e6ac8b44669a3efdb05d13e0eaa	prj_1a36171822df45cd845e51349a3802e1	material	mat_4b723192879f4e52a2b8d3e19da5c2bf	material.created	rainwater-db-import	2026-12-24T03:08:26.161Z	2026-12-24T03:08:26.169Z	导入材料：实时雨水情数据库 SL323-2011 总索引与命名规范	[]	2026-12-24T03:08:26.169Z
evt_64998a2a125b4f1c990b9010a8236048	prj_1a36171822df45cd845e51349a3802e1	material	mat_7112c6e8f0124319a7cd8cc114ccfa77	material.created	rainwater-db-import	2026-12-24T03:08:26.184Z	2026-12-24T03:08:26.191Z	导入材料：实时雨水情数据库 AI 使用指南	[]	2026-12-24T03:08:26.191Z
evt_4c19319dcce0418c9b37d11afffedb38	prj_1a36171822df45cd845e51349a3802e1	material	mat_cc529086eadc437587543d2d3807e34a	material.created	rainwater-db-import	2026-12-24T03:08:26.201Z	2026-12-24T03:08:26.209Z	导入材料：实时雨水情数据库 表间关系与数据模型	[]	2026-12-24T03:08:26.209Z
evt_713f5da4a4194782b7e1c9c0fb53b1a7	prj_1a36171822df45cd845e51349a3802e1	material	mat_f8f84113e6e2428aa067cb0feb0e2e8e	material.created	rainwater-db-import	2026-12-24T03:08:26.218Z	2026-12-24T03:08:26.225Z	导入材料：实时雨水情数据库 四核心表精装修（ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R / ST_RSVR_R）	[]	2026-12-24T03:08:26.225Z
evt_bc05dda82f094de6a18b12374347a1f9	prj_1a36171822df45cd845e51349a3802e1	project_data_source	dsrc_ca80045c7db542debe46db922fd5f262	data_source.created	system	2026-12-24T06:46:51.418Z	2026-12-24T06:46:51.426Z	SKBY2 后端 http://127.0.0.1:18888	["http://127.0.0.1:18888"]	2026-12-24T06:46:51.426Z
evt_3f65cf794f52416c80aab044c0785a38	prj_1a36171822df45cd845e51349a3802e1	project_data_source	dsrc_39d4972310504d9da86fd3aa1ebb25f5	data_source.created	system	2026-12-24T07:14:12.552Z	2026-12-24T07:14:12.565Z	SKBY2 业务库 D:\\TzxProject\\Dats\\SKBY\\data\\skby2.db	["D:\\\\TzxProject\\\\Dats\\\\SKBY\\\\data\\\\skby2.db"]	2026-12-24T07:14:12.565Z
evt_297c24dd15ef4ef1b90f6b24164ae36e	prj_1a36171822df45cd845e51349a3802e1	project_data_source	dsrc_430376ea8f734d3cb3f45b76b1fb86f7	data_source.created	system	2026-12-24T08:47:56.567Z	2026-12-24T08:47:56.575Z	雨水情库（只读） sqlserver	["sqlserver"]	2026-12-24T08:47:56.575Z
\.


--
-- Data for Name: external_facts; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.external_facts (fact_id, project_id, repository_id, source, kind, external_id, payload, received_at, actor_id, dedupe_key, created_at) FROM stdin;
fact_d32e1f3a1450479ba773c4e287df5c2c	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	d3a9cb1db3d5010c002e31bd39e8cdcda2bc7e8f	{"commit_sha":"d3a9cb1db3d5010c002e31bd39e8cdcda2bc7e8f","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T17:52:30+08:00","subject":"Allow repositories without a remote URL","files_changed":["center/src/db/repositories.mjs"],"branch":"master"}	2026-11-19T09:52:53.358Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:d3a9cb1db3d5010c002e31bd39e8cdcda2bc7e8f	2026-11-19T09:52:53.358Z
fact_59902949a9924a528dc6c42f7855b10e	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	01d6270143c0b84deb0e359a84fe958eb2b1f6fb	{"commit_sha":"01d6270143c0b84deb0e359a84fe958eb2b1f6fb","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T17:48:54+08:00","subject":"Read git history through a strict reader and verify submission commits","files_changed":["center/src/db/facts.mjs","center/src/db/repositories.mjs","center/src/db/submissions.mjs","center/src/git/reader.mjs","center/src/git/sync.mjs","center/src/http/routes/repositories.mjs","center/src/http/routes/submissions.mjs","center/test/git-sync.test.mjs","center/test/repository-sync.test.mjs","center/test/submission.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/repo.mjs","client/src/commands/verify.mjs","client/src/help.mjs","client/test/repo.test.mjs","client/test/verify.test.mjs","web/src/api.js","web/src/views/Repositories.vue","web/src/views/TaskDetail.vue"],"branch":"master"}	2026-11-19T09:52:53.386Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:01d6270143c0b84deb0e359a84fe958eb2b1f6fb	2026-11-19T09:52:53.386Z
fact_fcf07f391edf4633ab44d63615f1148f	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	e50f3a76ace9aafe69ec0ad1b9c250692dff705d	{"commit_sha":"e50f3a76ace9aafe69ec0ad1b9c250692dff705d","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T17:41:50+08:00","subject":"Sync real git history into project facts","files_changed":["center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/submissions.mjs","center/src/git/sync.mjs","center/src/http/routes/repositories.mjs","center/test/git-sync.test.mjs","center/test/integrations.test.mjs","client/src/api.mjs","client/src/commands/repo.mjs","client/src/help.mjs","web/src/api.js","web/src/views/Repositories.vue"],"branch":"master"}	2026-11-19T09:52:53.415Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:e50f3a76ace9aafe69ec0ad1b9c250692dff705d	2026-11-19T09:52:53.415Z
fact_b2972912853041b787c2460a4e7b2608	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	a0dda61b8b65830bb8d8be6272821013e0bb2d4d	{"commit_sha":"a0dda61b8b65830bb8d8be6272821013e0bb2d4d","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T17:29:15+08:00","subject":"Model project repositories as first-class git sources","files_changed":["center/src/db/facts.mjs","center/src/db/repositories.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/http/routes/repositories.mjs","center/src/http/server.mjs","center/test/repositories.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/repo.mjs","client/src/help.mjs","client/test/repo.test.mjs","web/src/api.js","web/src/nav.js","web/src/router.js","web/src/views/ProjectList.vue","web/src/views/Repositories.vue"],"branch":"master"}	2026-11-19T09:52:53.433Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:a0dda61b8b65830bb8d8be6272821013e0bb2d4d	2026-11-19T09:52:53.433Z
fact_2c818234ece649bca287b4e8fd8fd7a7	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	fb32954b7e86854a03fecca7642aace6700311dc	{"commit_sha":"fb32954b7e86854a03fecca7642aace6700311dc","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T17:23:14+08:00","subject":"Replace contract page explanations with sample data","files_changed":["center/src/db/artifacts.mjs","web/src/views/Contracts.vue"],"branch":"master"}	2026-11-19T09:52:53.449Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:fb32954b7e86854a03fecca7642aace6700311dc	2026-11-19T09:52:53.449Z
fact_d9e19f687e8c4ed09ebc81c10ce85640	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	23b2dff107465aed0f5ed011b589a1b08b7820d1	{"commit_sha":"23b2dff107465aed0f5ed011b589a1b08b7820d1","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T17:21:45+08:00","subject":"Strip explanatory copy from the panel","files_changed":["web/src/App.vue","web/src/views/Agents.vue","web/src/views/Changes.vue","web/src/views/Dashboard.vue","web/src/views/Materials.vue","web/src/views/ProjectList.vue","web/src/views/Requirements.vue","web/src/views/Settings.vue","web/src/views/Setup.vue","web/src/views/TaskDetail.vue","web/src/views/Tasks.vue","web/src/views/Timeline.vue","web/src/views/Trunk.vue"],"branch":"master"}	2026-11-19T09:52:53.465Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:23b2dff107465aed0f5ed011b589a1b08b7820d1	2026-11-19T09:52:53.465Z
fact_3a0cc77f3e8a4ba1b0108bd702bf7cf2	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	6828ed37831c875ead04df7b7ffec05ba97bd4bd	{"commit_sha":"6828ed37831c875ead04df7b7ffec05ba97bd4bd","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T17:10:33+08:00","subject":"Complete existing demo project instead of duplicating it","files_changed":["web/src/views/ProjectList.vue"],"branch":"master"}	2026-11-19T09:52:53.483Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:6828ed37831c875ead04df7b7ffec05ba97bd4bd	2026-11-19T09:52:53.483Z
fact_9e563d565c3f4868ae8cdf18bdffed3d	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	987f7de24640ff0ed0b5c320125223483a5f917b	{"commit_sha":"987f7de24640ff0ed0b5c320125223483a5f917b","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T15:13:23+08:00","subject":"Make the demo project cover contracts, materials, actors and impacts","files_changed":["center/src/http/routes/actors.mjs","center/src/http/routes/capabilities.mjs","web/src/views/ProjectList.vue"],"branch":"master"}	2026-11-19T09:52:53.499Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:987f7de24640ff0ed0b5c320125223483a5f917b	2026-11-19T09:52:53.499Z
fact_f3597c61949b42e69889d6cf60af99aa	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	14327f74859d237967862f0d1b045e106bb86422	{"commit_sha":"14327f74859d237967862f0d1b045e106bb86422","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T15:07:53+08:00","subject":"Preserve target_id when rebuilding impact_items","files_changed":["center/src/db/store.mjs","center/test/migration.test.mjs"],"branch":"master"}	2026-11-19T09:52:53.516Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:14327f74859d237967862f0d1b045e106bb86422	2026-11-19T09:52:53.516Z
fact_8acc5806ff824b11bd2d5a1de6fd0d3d	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	a705189e66ab47b3875fa49012c83a7aaac03c73	{"commit_sha":"a705189e66ab47b3875fa49012c83a7aaac03c73","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T14:59:42+08:00","subject":"Create impact source index after column migration","files_changed":["center/src/db/schema.sql","center/src/db/store.mjs"],"branch":"master"}	2026-11-19T09:52:53.531Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:a705189e66ab47b3875fa49012c83a7aaac03c73	2026-11-19T09:52:53.531Z
fact_9551b49c17294c7493f04395a3299ccc	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	07a5a632d997ab3e03b3a5fb69378749dd5bf8d1	{"commit_sha":"07a5a632d997ab3e03b3a5fb69378749dd5bf8d1","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T14:57:48+08:00","subject":"Add project logo and refresh README","files_changed":["README.md","logo-preview.png","logo.ico","logo.png","logo.svg"],"branch":"master"}	2026-11-19T09:52:53.552Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:07a5a632d997ab3e03b3a5fb69378749dd5bf8d1	2026-11-19T09:52:53.552Z
fact_c99a5ef67e9e4ef99eeb92b8eb924214	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	d48d8ece6d333f944629d441bdef79624bb3bee6	{"commit_sha":"d48d8ece6d333f944629d441bdef79624bb3bee6","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T14:17:01+08:00","subject":"Mark implementation plan branches A-G as complete","files_changed":["README.md","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/10_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\346\\\\226\\\\271\\\\346\\\\241\\\\210.md\\""],"branch":"master"}	2026-11-19T09:52:53.568Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:d48d8ece6d333f944629d441bdef79624bb3bee6	2026-11-19T09:52:53.568Z
fact_cc775b1dc81c4bc18ad677da212eb240	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	b14d0929fed226bc238ae2a4911e3f8fed1914cb	{"commit_sha":"b14d0929fed226bc238ae2a4911e3f8fed1914cb","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T14:14:47+08:00","subject":"Add read-only external tool integration (G branch)","files_changed":["center/src/db/facts.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/submissions.mjs","center/src/http/routes/integrations.mjs","center/src/http/routes/protocol.mjs","center/src/http/server.mjs","center/src/protocol/outbox.mjs","center/test/integrations.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/fact.mjs","client/src/commands/subscribe.mjs","client/src/commands/task.mjs","client/src/help.mjs","client/test/integrations.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/12_\\\\345\\\\244\\\\226\\\\351\\\\203\\\\250\\\\345\\\\267\\\\245\\\\345\\\\205\\\\267\\\\351\\\\200\\\\202\\\\351\\\\205\\\\215\\\\350\\\\215\\\\211\\\\346\\\\241\\\\210.md\\""],"branch":"master"}	2026-11-19T09:52:53.584Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:b14d0929fed226bc238ae2a4911e3f8fed1914cb	2026-11-19T09:52:53.584Z
fact_5f7aa61eacba47fc98425327c39773ac	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	ec14adb909a09e0f4d63f91363145f36045b63be	{"commit_sha":"ec14adb909a09e0f4d63f91363145f36045b63be","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T14:07:03+08:00","subject":"Add database dialect layer with export and migration scripts (branch F)","files_changed":["center/README.md","center/bin/center.mjs","center/bin/export-data.mjs","center/bin/import-data.mjs","center/bin/sqlite-to-sql.mjs","center/src/db/dialect.mjs","center/src/db/dialects/sqlite.mjs","center/src/db/store.mjs","center/src/init-db.mjs","center/src/setup.mjs","center/test/dialect.test.mjs","center/test/export-import.test.mjs","center/test/setup.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/07_\\\\346\\\\225\\\\260\\\\346\\\\215\\\\256\\\\345\\\\272\\\\223\\\\351\\\\200\\\\202\\\\351\\\\205\\\\215\\\\344\\\\270\\\\216\\\\351\\\\203\\\\250\\\\347\\\\275\\\\262.md\\"","package.json"],"branch":"master"}	2026-11-19T09:52:53.602Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:ec14adb909a09e0f4d63f91363145f36045b63be	2026-11-19T09:52:53.602Z
fact_53c46873e1cf43b1afac054429ecf05a	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	291138d8cdccf35c8539a37788c6ca91d7932474	{"commit_sha":"291138d8cdccf35c8539a37788c6ca91d7932474","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T13:59:59+08:00","subject":"Add notifications and runtime reliability (E branch)","files_changed":["center/src/db/changes.mjs","center/src/db/notifications.mjs","center/src/db/requirements.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/submissions.mjs","center/src/db/tasks.mjs","center/src/http/routes/admin.mjs","center/src/http/routes/notifications.mjs","center/src/http/server.mjs","center/src/notify/notifier.mjs","center/src/notify/scan.mjs","center/src/reliability/backup.mjs","center/test/notify.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/admin.mjs","client/src/commands/notify.mjs","client/src/help.mjs","web/src/App.vue","web/src/api.js","web/src/views/Settings.vue"],"branch":"master"}	2026-11-19T09:52:53.618Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:291138d8cdccf35c8539a37788c6ca91d7932474	2026-11-19T09:52:53.618Z
fact_a4db4a44bb32431eb5ec7950a14d2bd2	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	bd1f1204d32d319d64a82dcfbfe2c2ddca45078c	{"commit_sha":"bd1f1204d32d319d64a82dcfbfe2c2ddca45078c","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T13:52:08+08:00","subject":"Add admins, project roles and security modes (branch D)","files_changed":["center/src/auth/policy.mjs","center/src/config.mjs","center/src/db/actors.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/http/routes/actors.mjs","center/src/http/routes/artifacts.mjs","center/src/http/routes/changes.mjs","center/src/http/routes/conventions.mjs","center/src/http/routes/requirements.mjs","center/src/http/routes/submissions.mjs","center/src/http/routes/trunk.mjs","center/src/setup.mjs","center/test/actors.test.mjs","center/test/authorization.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","web/src/api.js","web/src/views/Agents.vue","web/src/views/Settings.vue"],"branch":"master"}	2026-11-19T09:52:53.635Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:bd1f1204d32d319d64a82dcfbfe2c2ddca45078c	2026-11-19T09:52:53.635Z
fact_69f4c1b647534625a4ce2eec57783014	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	ea807e192c620a04cbb0dfcbef5f534780949250	{"commit_sha":"ea807e192c620a04cbb0dfcbef5f534780949250","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T22:11:57+08:00","subject":"Refresh AI status after setup changes","files_changed":["web/src/App.vue","web/src/appState.js","web/src/views/Settings.vue","web/src/views/Setup.vue"],"branch":"master"}	2026-11-19T09:52:53.979Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:ea807e192c620a04cbb0dfcbef5f534780949250	2026-11-19T09:52:53.979Z
fact_2efd4707c26c4251aee967b09b30d74d	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	96f3ce160c18200edee6a2c9767129c8ff429752	{"commit_sha":"96f3ce160c18200edee6a2c9767129c8ff429752","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T13:35:31+08:00","subject":"Add materials intake with AI extraction and human adoption (C branch)","files_changed":["center/src/ai/materials.mjs","center/src/db/materials.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/http/routes/materials.mjs","center/src/http/server.mjs","center/src/store.mjs","center/test/materials.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/material.mjs","client/src/help.mjs","client/test/materials.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","web/src/api.js","web/src/nav.js","web/src/router.js","web/src/views/Materials.vue"],"branch":"master"}	2026-11-19T09:52:53.652Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:96f3ce160c18200edee6a2c9767129c8ff429752	2026-11-19T09:52:53.652Z
fact_b5bb79c7d320490da972169d6f03c065	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	95f85d38c0affc2648c7bd04ac31eb8b3198252b	{"commit_sha":"95f85d38c0affc2648c7bd04ac31eb8b3198252b","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T13:29:54+08:00","subject":"Add contract change impact analysis (branch B)","files_changed":["center/src/db/artifacts.mjs","center/src/db/changes.mjs","center/src/db/impacts.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/http/routes/artifacts.mjs","center/src/http/routes/impacts.mjs","center/src/http/server.mjs","center/src/store.mjs","center/test/artifact-impact.test.mjs","web/src/api.js","web/src/views/Contracts.vue","web/src/views/Dashboard.vue"],"branch":"master"}	2026-11-19T09:52:53.669Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:95f85d38c0affc2648c7bd04ac31eb8b3198252b	2026-11-19T09:52:53.669Z
fact_9d1b4503134848cfb3aca149e6e0478b	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	9956445128440bb285e6b6b68ef7c112c49bf283	{"commit_sha":"9956445128440bb285e6b6b68ef7c112c49bf283","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T12:53:49+08:00","subject":"Add contracts workspace with conventions, templates, contracts, docs, mock and references","files_changed":["center/src/db/artifacts.mjs","center/src/http/routes/artifacts.mjs","center/test/artifacts.test.mjs","web/src/api.js","web/src/nav.js","web/src/router.js","web/src/views/Contracts.vue","web/src/views/RequirementDetail.vue"],"branch":"master"}	2026-11-19T09:52:53.687Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:9956445128440bb285e6b6b68ef7c112c49bf283	2026-11-19T09:52:53.687Z
fact_f99e0333db5448318aa6e3b54242cd81	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	9219edecc51b6f78d82c82e1efc6ffff97e89fe7	{"commit_sha":"9219edecc51b6f78d82c82e1efc6ffff97e89fe7","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T12:40:41+08:00","subject":"Record P5 completion in the implementation plan","files_changed":["\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\""],"branch":"master"}	2026-11-19T09:52:53.706Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:9219edecc51b6f78d82c82e1efc6ffff97e89fe7	2026-11-19T09:52:53.706Z
fact_5f56aec5987b46a5b5dfa488075640b8	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	cc877aa84befa9c5b0f26e037e7d5ba0c5d1c774	{"commit_sha":"cc877aa84befa9c5b0f26e037e7d5ba0c5d1c774","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T12:40:02+08:00","subject":"Add multi-agent observability panel and lease-aware task views (P5 UI)","files_changed":["web/src/App.vue","web/src/agents-meta.js","web/src/api.js","web/src/nav.js","web/src/router.js","web/src/styles.css","web/src/views/Agents.vue","web/src/views/Dashboard.vue","web/src/views/TaskDetail.vue","web/src/views/Tasks.vue"],"branch":"master"}	2026-11-19T09:52:53.725Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:cc877aa84befa9c5b0f26e037e7d5ba0c5d1c774	2026-11-19T09:52:53.725Z
fact_ec31631d06de4579bb7e6f803d55d9ed	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	5d72c51ce417940fec8b72aa3c7df0eb2a5816c4	{"commit_sha":"5d72c51ce417940fec8b72aa3c7df0eb2a5816c4","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T12:34:28+08:00","subject":"Add observability for actors, stuck tasks and pipeline stats (P5 backend)","files_changed":["center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/tasks.mjs","center/src/http/routes/context.mjs","center/src/http/routes/observability.mjs","center/src/http/server.mjs","center/src/observability/metrics.mjs","center/src/protocol/idempotency.mjs","center/test/observability.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/observe.mjs","client/src/help.mjs","client/test/observe.test.mjs","web/src/api.js"],"branch":"master"}	2026-11-19T09:52:53.742Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:5d72c51ce417940fec8b72aa3c7df0eb2a5816c4	2026-11-19T09:52:53.742Z
fact_90fe6ca0acdf4252bd0538566430f35b	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	09dbb1ed8fc8743f8ef5117f92dc15fbc7c4504a	{"commit_sha":"09dbb1ed8fc8743f8ef5117f92dc15fbc7c4504a","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T12:14:11+08:00","subject":"Add task context bundles and agent access API (P4)","files_changed":["center/src/context/bundle.mjs","center/src/db/capabilities.mjs","center/src/db/dependencies.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/http/routes/agent.mjs","center/src/http/routes/capabilities.mjs","center/src/http/routes/context.mjs","center/src/http/server.mjs","center/src/store.mjs","center/test/agent-api.test.mjs","center/test/context.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/agent.mjs","client/src/commands/candidates.mjs","client/src/commands/caps.mjs","client/src/help.mjs","client/test/agent.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\""],"branch":"master"}	2026-11-19T09:52:53.759Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:09dbb1ed8fc8743f8ef5117f92dc15fbc7c4504a	2026-11-19T09:52:53.759Z
fact_536a8fead0e343a28712483d415f269c	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	e614e25e168bd17a45f70c6f21b71d6fa14d4a12	{"commit_sha":"e614e25e168bd17a45f70c6f21b71d6fa14d4a12","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T18:38:24+08:00","subject":"Add trunk changes and impact handling (T5)","files_changed":["center/src/schema.sql","center/src/server.mjs","center/src/store.mjs","center/test/change.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/change.mjs","client/src/commands/impact.mjs","client/src/help.mjs","client/src/limits.mjs","client/test/change.test.mjs","\\"docs/04_\\\\350\\\\257\\\\246\\\\347\\\\273\\\\206\\\\346\\\\226\\\\271\\\\346\\\\241\\\\210.md\\""],"branch":"master"}	2026-11-19T09:52:54.121Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:e614e25e168bd17a45f70c6f21b71d6fa14d4a12	2026-11-19T09:52:54.121Z
fact_4d3f551335a04c52a27f276577f83add	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	44473d143d615561244bf4ad2906d9b99695fbf8	{"commit_sha":"44473d143d615561244bf4ad2906d9b99695fbf8","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T12:07:43+08:00","subject":"Add protocol layer with idempotency, versioning and outbox (P3)","files_changed":["center/src/db/artifacts.mjs","center/src/db/claims.mjs","center/src/db/requirements.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/submissions.mjs","center/src/http/routes/protocol.mjs","center/src/http/server.mjs","center/src/protocol/idempotency.mjs","center/src/protocol/outbox.mjs","center/src/protocol/version.mjs","center/test/protocol.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/command.mjs","client/src/commands/outbox.mjs","client/src/help.mjs","client/test/protocol.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\""],"branch":"master"}	2026-11-19T09:52:53.775Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:44473d143d615561244bf4ad2906d9b99695fbf8	2026-11-19T09:52:53.775Z
fact_f5b6aaba0c8643daa6bb2db9894075b2	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	1f34addd99af731d7cdcbb885d74bbd1f0e1471d	{"commit_sha":"1f34addd99af731d7cdcbb885d74bbd1f0e1471d","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T12:01:43+08:00","subject":"Add role-based claims with leases and fencing (P2)","files_changed":["center/src/db/claims.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/submissions.mjs","center/src/db/tasks.mjs","center/src/http/routes/tasks.mjs","center/src/store.mjs","center/test/lease.test.mjs","center/test/submission.test.mjs","center/test/task.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/claim.mjs","client/src/commands/deliver.mjs","client/src/commands/heartbeat.mjs","client/src/commands/release.mjs","client/src/help.mjs","client/test/tasks.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\""],"branch":"master"}	2026-11-19T09:52:53.793Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:1f34addd99af731d7cdcbb885d74bbd1f0e1471d	2026-11-19T09:52:53.793Z
fact_0b8df68571494ac5a77efbbd12bb05fe	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	0705c4daa79efa7fbc9791535fcd93da9d245050	{"commit_sha":"0705c4daa79efa7fbc9791535fcd93da9d245050","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T11:46:20+08:00","subject":"Add identity and authorization foundation (P1)","files_changed":["center/src/auth/policy.mjs","center/src/config.mjs","center/src/db/actors.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/http/routes/actors.mjs","center/src/http/routes/artifacts.mjs","center/src/http/routes/changes.mjs","center/src/http/routes/conventions.mjs","center/src/http/routes/requirements.mjs","center/src/http/routes/submissions.mjs","center/src/http/routes/trunk.mjs","center/src/http/server.mjs","center/src/store.mjs","center/test/actors.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/actor.mjs","client/src/commands/delegate.mjs","client/src/commands/member.mjs","client/src/help.mjs","client/test/actors.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\""],"branch":"master"}	2026-11-19T09:52:53.810Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:0705c4daa79efa7fbc9791535fcd93da9d245050	2026-11-19T09:52:53.810Z
fact_e9e0e39e94aa4841b1edf2b00094a36d	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	b6eea9b886b733cd41b38e325ffe2ee23cfb47f3	{"commit_sha":"b6eea9b886b733cd41b38e325ffe2ee23cfb47f3","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T11:07:27+08:00","subject":"Design full multi-agent foundation instead of a minimal patch","files_changed":["README.md","\\"docs/11_\\\\345\\\\244\\\\232Agent\\\\346\\\\216\\\\245\\\\345\\\\205\\\\245\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241.md\\"","\\"docs/11_\\\\345\\\\244\\\\232Agent\\\\346\\\\216\\\\245\\\\345\\\\205\\\\245\\\\351\\\\242\\\\204\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241.md\\""],"branch":"master"}	2026-11-19T09:52:53.827Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:b6eea9b886b733cd41b38e325ffe2ee23cfb47f3	2026-11-19T09:52:53.827Z
fact_1d55d638ff0e46709d82dca91a249bf4	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	43f61cf8dbe1463e888917377276956bf343806d	{"commit_sha":"43f61cf8dbe1463e888917377276956bf343806d","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T11:03:31+08:00","subject":"Add multi-agent readiness assessment","files_changed":["README.md","\\"docs/11_\\\\345\\\\244\\\\232Agent\\\\346\\\\216\\\\245\\\\345\\\\205\\\\245\\\\351\\\\242\\\\204\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241.md\\""],"branch":"master"}	2026-11-19T09:52:53.845Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:43f61cf8dbe1463e888917377276956bf343806d	2026-11-19T09:52:53.845Z
fact_3fd881187786445b8f4c7e71e155d5c4	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	d555b2b907ce5a33f42a16b64bd02f8925360cc2	{"commit_sha":"d555b2b907ce5a33f42a16b64bd02f8925360cc2","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T10:58:18+08:00","subject":"Wire contract features into the panel and demo project","files_changed":["web/src/api.js","web/src/views/ProjectList.vue"],"branch":"master"}	2026-11-19T09:52:53.861Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:d555b2b907ce5a33f42a16b64bd02f8925360cc2	2026-11-19T09:52:53.861Z
fact_3fd0c057a7744d50915c5ada1bafb08e	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	ce346c0358daa37d25bb88f3e726b6426dd3dd03	{"commit_sha":"ce346c0358daa37d25bb88f3e726b6426dd3dd03","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T10:51:17+08:00","subject":"Consolidate growth plans into a single implementation plan","files_changed":["README.md","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/10_\\\\345\\\\220\\\\216\\\\347\\\\273\\\\255\\\\347\\\\224\\\\237\\\\351\\\\225\\\\277\\\\350\\\\247\\\\204\\\\345\\\\210\\\\222.md\\"","\\"docs/10_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\346\\\\226\\\\271\\\\346\\\\241\\\\210.md\\"","\\"docs/11_\\\\345\\\\220\\\\216\\\\347\\\\273\\\\255\\\\346\\\\236\\\\235\\\\345\\\\217\\\\266\\\\350\\\\247\\\\204\\\\345\\\\210\\\\222\\\\344\\\\270\\\\216\\\\347\\\\241\\\\256\\\\350\\\\256\\\\244\\\\346\\\\270\\\\205\\\\345\\\\215\\\\225.md\\""],"branch":"master"}	2026-11-19T09:52:53.877Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:ce346c0358daa37d25bb88f3e726b6426dd3dd03	2026-11-19T09:52:53.877Z
fact_dfe071deeaec49c09fc6088c81c5e897	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	46f52553e3c26857ae3eb758f92d9766bdee7435	{"commit_sha":"46f52553e3c26857ae3eb758f92d9766bdee7435","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-15T12:00:54+08:00","subject":"feat(stations): 站表文件标注 stThirdApi 来源时不再补 SQLite；增加严格行政区划过滤","files_changed":["docs/third-api-stapi.md","precip-py/stations.py","server-py/scripts/rebuild_st_stbprp_json.py"],"branch":"master"}	2026-12-22T11:54:15.141Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:46f52553e3c26857ae3eb758f92d9766bdee7435	2026-12-22T11:54:15.141Z
fact_511fa76fa5244573b03f64be671dcfb6	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	b3a65b5a192827d488840686e2990253013ef876	{"commit_sha":"b3a65b5a192827d488840686e2990253013ef876","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T10:49:59+08:00","subject":"Add contract-first orchestration advice and adoption (T14)","files_changed":["center/src/ai/contract-orchestration.mjs","center/src/db/enums.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/http/routes/ai.mjs","center/test/contract-orchestration.test.mjs","client/README.md","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/orchestrate.mjs","client/src/help.mjs","client/test/orchestrate.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/09_\\\\351\\\\241\\\\271\\\\347\\\\233\\\\256\\\\345\\\\245\\\\221\\\\347\\\\272\\\\246\\\\347\\\\274\\\\226\\\\346\\\\216\\\\222\\\\344\\\\270\\\\216\\\\346\\\\216\\\\245\\\\345\\\\217\\\\243\\\\345\\\\210\\\\266\\\\345\\\\223\\\\201.md\\""],"branch":"master"}	2026-11-19T09:52:53.894Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:b3a65b5a192827d488840686e2990253013ef876	2026-11-19T09:52:53.894Z
fact_e3424bdc10724f049b4c06cd02d0d08e	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	042c887e6eedca411534bed88025cf2a5cf5b09d	{"commit_sha":"042c887e6eedca411534bed88025cf2a5cf5b09d","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T01:27:08+08:00","subject":"Add versioned artifacts, OpenAPI validation, docs and mock (T13)","files_changed":["README.md","center/AGENTS.md","center/README.md","center/src/contracts/openapi.mjs","center/src/db/artifacts.mjs","center/src/http/routes/artifacts.mjs","center/src/http/routes/mock.mjs","center/src/http/server.mjs","center/src/store.mjs","center/test/artifacts.test.mjs","client/README.md","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/artifact.mjs","client/src/help.mjs","client/test/artifact.test.mjs","\\"docs/04_\\\\350\\\\257\\\\246\\\\347\\\\273\\\\206\\\\346\\\\226\\\\271\\\\346\\\\241\\\\210.md\\"","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/09_\\\\351\\\\241\\\\271\\\\347\\\\233\\\\256\\\\345\\\\245\\\\221\\\\347\\\\272\\\\246\\\\347\\\\274\\\\226\\\\346\\\\216\\\\222\\\\344\\\\270\\\\216\\\\346\\\\216\\\\245\\\\345\\\\217\\\\243\\\\345\\\\210\\\\266\\\\345\\\\223\\\\201.md\\"","\\"docs/10_\\\\345\\\\220\\\\216\\\\347\\\\273\\\\255\\\\347\\\\224\\\\237\\\\351\\\\225\\\\277\\\\350\\\\247\\\\204\\\\345\\\\210\\\\222.md\\"","\\"docs/11_\\\\345\\\\220\\\\216\\\\347\\\\273\\\\255\\\\346\\\\236\\\\235\\\\345\\\\217\\\\266\\\\350\\\\247\\\\204\\\\345\\\\210\\\\222\\\\344\\\\270\\\\216\\\\347\\\\241\\\\256\\\\350\\\\256\\\\244\\\\346\\\\270\\\\205\\\\345\\\\215\\\\225.md\\""],"branch":"master"}	2026-11-19T09:52:53.911Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:042c887e6eedca411534bed88025cf2a5cf5b09d	2026-11-19T09:52:53.911Z
fact_61740f9497c448b99654033928a03fde	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	df4c082ca859b1d3f151e0486f339be98ab639bb	{"commit_sha":"df4c082ca859b1d3f151e0486f339be98ab639bb","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T00:42:05+08:00","subject":"Align convention and workflow definitions","files_changed":["center/src/db/conventions.mjs","center/src/db/definition-events.mjs","center/src/db/enums.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/workflows.mjs","center/src/http/routes/workflows.mjs","center/src/store.mjs","center/test/contracts.test.mjs","client/src/commands/convention.mjs","client/src/commands/workflow.mjs","client/test/contracts.test.mjs","\\"docs/09_\\\\351\\\\241\\\\271\\\\347\\\\233\\\\256\\\\345\\\\245\\\\221\\\\347\\\\272\\\\246\\\\347\\\\274\\\\226\\\\346\\\\216\\\\222\\\\344\\\\270\\\\216\\\\346\\\\216\\\\245\\\\345\\\\217\\\\243\\\\345\\\\210\\\\266\\\\345\\\\223\\\\201.md\\"","\\"docs/10_\\\\345\\\\220\\\\216\\\\347\\\\273\\\\255\\\\347\\\\224\\\\237\\\\351\\\\225\\\\277\\\\350\\\\247\\\\204\\\\345\\\\210\\\\222.md\\""],"branch":"master"}	2026-11-19T09:52:53.927Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:df4c082ca859b1d3f151e0486f339be98ab639bb	2026-11-19T09:52:53.927Z
fact_8259de47623f444cbc8f0089d5726a6c	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	ed392acc348437103b2607ef97159e58e966ab56	{"commit_sha":"ed392acc348437103b2607ef97159e58e966ab56","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-19T00:28:03+08:00","subject":"Add project convention packs and workflow templates (T12)","files_changed":["README.md","center/src/db/conventions.mjs","center/src/db/enums.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/workflows.mjs","center/src/http/routes/conventions.mjs","center/src/http/routes/workflows.mjs","center/src/http/server.mjs","center/src/store.mjs","center/test/contracts.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/convention.mjs","client/src/commands/workflow.mjs","client/src/help.mjs","client/test/contracts.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/09_\\\\351\\\\241\\\\271\\\\347\\\\233\\\\256\\\\345\\\\245\\\\221\\\\347\\\\272\\\\246\\\\347\\\\274\\\\226\\\\346\\\\216\\\\222\\\\344\\\\270\\\\216\\\\346\\\\216\\\\245\\\\345\\\\217\\\\243\\\\345\\\\210\\\\266\\\\345\\\\223\\\\201.md\\"","\\"docs/10_\\\\345\\\\220\\\\216\\\\347\\\\273\\\\255\\\\347\\\\224\\\\237\\\\351\\\\225\\\\277\\\\350\\\\247\\\\204\\\\345\\\\210\\\\222.md\\""],"branch":"master"}	2026-11-19T09:52:53.944Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:ed392acc348437103b2607ef97159e58e966ab56	2026-11-19T09:52:53.944Z
fact_4f08487b55f4487a88a50700df4c29cd	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	1e6fa4970615aa21ad320efe3c9ad0a3308dd568	{"commit_sha":"1e6fa4970615aa21ad320efe3c9ad0a3308dd568","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T23:00:29+08:00","subject":"Productize panel and enforce sap-cloud URL contract (T11)","files_changed":["README.md","center/README.md","center/src/http/server.mjs","center/test/ai.test.mjs","center/test/change.test.mjs","center/test/setup.test.mjs","center/test/submission.test.mjs","center/test/task.test.mjs","center/test/trunk.test.mjs","center/test/url-prefix.test.mjs","client/README.md","client/src/api.mjs","client/test/advise.test.mjs","client/test/api.test.mjs","client/test/change.test.mjs","client/test/deliver.test.mjs","client/test/tasks.test.mjs","client/test/trunk.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/07_\\\\346\\\\225\\\\260\\\\346\\\\215\\\\256\\\\345\\\\272\\\\223\\\\351\\\\200\\\\202\\\\351\\\\205\\\\215\\\\344\\\\270\\\\216\\\\351\\\\203\\\\250\\\\347\\\\275\\\\262.md\\"","\\"docs/08_\\\\351\\\\235\\\\242\\\\346\\\\235\\\\277\\\\344\\\\272\\\\247\\\\345\\\\223\\\\201\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241\\\\344\\\\270\\\\216URL\\\\345\\\\245\\\\221\\\\347\\\\272\\\\246.md\\"","web/src/App.vue","web/src/api.js","web/src/components/ActionQueue.vue","web/src/components/ProjectMetrics.vue","web/src/components/TrunkQuality.vue","web/src/nav.js","web/src/router.js","web/src/styles.css","web/src/views/Changes.vue","web/src/views/Dashboard.vue","web/src/views/ProjectList.vue","web/src/views/RequirementDetail.vue","web/src/views/Requirements.vue","web/src/views/Setup.vue","web/src/views/TaskDetail.vue","web/src/views/Tasks.vue","web/src/views/Timeline.vue","web/src/views/Trunk.vue","web/vite.config.js"],"branch":"master"}	2026-11-19T09:52:53.960Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:1e6fa4970615aa21ad320efe3c9ad0a3308dd568	2026-11-19T09:52:53.960Z
fact_76d7ea971f4249feaa82238602c4cb71	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	aad5fa711c8649e5b6993b07712e41da7cc8e3b0	{"commit_sha":"aad5fa711c8649e5b6993b07712e41da7cc8e3b0","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T21:27:31+08:00","subject":"Add setup wizard and layered config (T10)","files_changed":[".gitignore","README.md","center/README.md","center/bin/center.mjs","center/src/config.mjs","center/src/http/routes/setup.mjs","center/src/http/server.mjs","center/src/setup.mjs","center/test/setup.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/07_\\\\346\\\\225\\\\260\\\\346\\\\215\\\\256\\\\345\\\\272\\\\223\\\\351\\\\200\\\\202\\\\351\\\\205\\\\215\\\\344\\\\270\\\\216\\\\351\\\\203\\\\250\\\\347\\\\275\\\\262.md\\"","web/src/App.vue","web/src/api.js","web/src/router.js","web/src/views/Settings.vue","web/src/views/Setup.vue"],"branch":"master"}	2026-11-19T09:52:53.996Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:aad5fa711c8649e5b6993b07712e41da7cc8e3b0	2026-11-19T09:52:53.996Z
fact_500365cc692948bc945522fd3444eedd	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	da5c52e323b0415070c84b348149a81b2cfca826	{"commit_sha":"da5c52e323b0415070c84b348149a81b2cfca826","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T21:11:50+08:00","subject":"Add Vue 3 + Element Plus panel (T9)","files_changed":[".gitignore","README.md","center/src/config.mjs","center/src/http/routes/events.mjs","center/src/http/server.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","package.json","web/index.html","web/package-lock.json","web/package.json","web/src/App.vue","web/src/api.js","web/src/components/EmptyState.vue","web/src/components/StatusTag.vue","web/src/components/SuggestionCard.vue","web/src/main.js","web/src/router.js","web/src/status.js","web/src/styles.css","web/src/views/Changes.vue","web/src/views/Dashboard.vue","web/src/views/ProjectList.vue","web/src/views/RequirementDetail.vue","web/src/views/Requirements.vue","web/src/views/TaskDetail.vue","web/src/views/Tasks.vue","web/src/views/Timeline.vue","web/src/views/Trunk.vue","web/vite.config.js"],"branch":"master"}	2026-11-19T09:52:54.013Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:da5c52e323b0415070c84b348149a81b2cfca826	2026-11-19T09:52:54.013Z
fact_79435d2777cd4a87b1657ca761588358	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	f7ca015ab55cb6a5d6e5dff3ac2c6c260b4ef769	{"commit_sha":"f7ca015ab55cb6a5d6e5dff3ac2c6c260b4ef769","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T20:43:51+08:00","subject":"Add model advisory layer (T8)","files_changed":["center/README.md","center/src/ai/advisor.mjs","center/src/ai/prompts.mjs","center/src/ai/provider.mjs","center/src/config.mjs","center/src/db/ai.mjs","center/src/db/enums.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/http/routes/ai.mjs","center/src/http/server.mjs","center/src/store.mjs","center/test/ai.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/advise.mjs","client/src/commands/impacts.mjs","client/src/commands/plan.mjs","client/src/format.mjs","client/src/help.mjs","client/test/advise.test.mjs"],"branch":"master"}	2026-11-19T09:52:54.030Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:f7ca015ab55cb6a5d6e5dff3ac2c6c260b4ef769	2026-11-19T09:52:54.030Z
fact_55d6fa1053344b03840f73f835baadd2	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	457db0aab75e6d9511e08ad4afad6d309e9f5654	{"commit_sha":"457db0aab75e6d9511e08ad4afad6d309e9f5654","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T20:26:20+08:00","subject":"Restructure center into db/http layers (T7)","files_changed":["center/AGENTS.md","center/README.md","center/bin/center.mjs","center/src/config.mjs","center/src/db/changes.mjs","center/src/db/enums.mjs","center/src/db/events.mjs","center/src/db/json.mjs","center/src/db/projects.mjs","center/src/db/requirements.mjs","center/src/db/schema.sql","center/src/db/store.mjs","center/src/db/submissions.mjs","center/src/db/tasks.mjs","center/src/db/trunk.mjs","center/src/http/routes/changes.mjs","center/src/http/routes/projects.mjs","center/src/http/routes/requirements.mjs","center/src/http/routes/submissions.mjs","center/src/http/routes/tasks.mjs","center/src/http/routes/trunk.mjs","center/src/http/server.mjs","center/src/init-db.mjs","center/src/server.mjs","center/src/store.mjs","client/src/commands/change.mjs","client/src/commands/claim.mjs","client/src/commands/decide.mjs","client/src/commands/deliver.mjs","client/src/commands/impact.mjs","client/src/commands/release.mjs","client/src/commands/review.mjs","client/src/commands/show.mjs","client/src/commands/submit.mjs","client/src/commands/tasks.mjs","client/src/commands/trunk.mjs","client/src/format.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","\\"docs/06_\\\\344\\\\270\\\\255\\\\345\\\\277\\\\203\\\\345\\\\242\\\\236\\\\345\\\\274\\\\272\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241.md\\""],"branch":"master"}	2026-11-19T09:52:54.047Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:457db0aab75e6d9511e08ad4afad6d309e9f5654	2026-11-19T09:52:54.047Z
fact_5a0938d30a5b48eb8fac4c8531a22bc4	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	b50758a0b00ed3ce6a48200876e43f10a47c9c57	{"commit_sha":"b50758a0b00ed3ce6a48200876e43f10a47c9c57","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T19:53:49+08:00","subject":"Enforce trunk linkage and refresh READMEs","files_changed":["README.md","center/README.md","center/package.json","center/src/server.mjs","center/src/store.mjs","center/test/requirement.test.mjs","center/test/submission.test.mjs","center/test/task.test.mjs","client/README.md"],"branch":"master"}	2026-11-19T09:52:54.069Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:b50758a0b00ed3ce6a48200876e43f10a47c9c57	2026-11-19T09:52:54.069Z
fact_b3664f77bd434b54b061adf47e48924e	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	20e04a911cae3b1b631e678109fb9d3f1ff54ac0	{"commit_sha":"20e04a911cae3b1b631e678109fb9d3f1ff54ac0","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T18:57:19+08:00","subject":"Complete core chain end to end (T6)","files_changed":["README.md","center/README.md","center/package.json","center/src/server.mjs","center/src/store.mjs","center/test/trunk.test.mjs","client/README.md","client/bin/e2e.mjs","client/bin/sap.mjs","client/package.json","client/src/api.mjs","client/src/commands/trunk.mjs","client/src/help.mjs","client/src/limits.mjs","client/test/trunk.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\"","package.json"],"branch":"master"}	2026-11-19T09:52:54.096Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:20e04a911cae3b1b631e678109fb9d3f1ff54ac0	2026-11-19T09:52:54.096Z
fact_2728224dd28b4983a1a48676ac778e22	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	22e50d7cc11ff8717f0c59e3e91f5645c1ab7d52	{"commit_sha":"22e50d7cc11ff8717f0c59e3e91f5645c1ab7d52","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T09:55:27+08:00","subject":"docs: record map icon toolbar","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.433Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:22e50d7cc11ff8717f0c59e3e91f5645c1ab7d52	2026-12-22T11:54:17.433Z
fact_c60e3ab3414c48428d1bdc5d7743ff22	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	0fbfbe89d025ac509d7c982d801c383b8cd34d90	{"commit_sha":"0fbfbe89d025ac509d7c982d801c383b8cd34d90","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T18:22:06+08:00","subject":"Add submissions and reviews (T4)","files_changed":["center/src/server.mjs","center/src/store.mjs","center/test/submission.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/args.mjs","client/src/commands/deliver.mjs","client/src/commands/review.mjs","client/src/commands/show.mjs","client/src/help.mjs","client/src/limits.mjs","client/test/deliver.test.mjs"],"branch":"master"}	2026-11-19T09:52:54.146Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:0fbfbe89d025ac509d7c982d801c383b8cd34d90	2026-11-19T09:52:54.146Z
fact_6e4a4ce8c0d843bca89cd318282ea4e1	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	275ebd543ef344e1f19b199d52c58a640ca61892	{"commit_sha":"275ebd543ef344e1f19b199d52c58a640ca61892","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T18:03:46+08:00","subject":"Add tasks and atomic claims (T3)","files_changed":["center/src/server.mjs","center/src/store.mjs","center/test/task.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/commands/claim.mjs","client/src/commands/release.mjs","client/src/commands/tasks.mjs","client/src/help.mjs","client/src/limits.mjs","client/test/tasks.test.mjs"],"branch":"master"}	2026-11-19T09:52:54.172Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:275ebd543ef344e1f19b199d52c58a640ca61892	2026-11-19T09:52:54.172Z
fact_af2137bbaad644529224e9e493498652	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	d4dbefa5ede2747c39e602120c2741469130ab3e	{"commit_sha":"d4dbefa5ede2747c39e602120c2741469130ab3e","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T17:51:08+08:00","subject":"Add requirement, assessment and decision layer (T2)","files_changed":["center/bin/center.mjs","center/src/schema.sql","center/src/server.mjs","center/src/store.mjs","center/test/requirement.test.mjs","client/bin/sap.mjs","client/src/api.mjs","client/src/args.mjs","client/src/commands/decide.mjs","client/src/commands/show.mjs","client/src/commands/submit.mjs","client/src/help.mjs","client/src/limits.mjs","client/test/api.test.mjs","\\"docs/04_\\\\350\\\\257\\\\246\\\\347\\\\273\\\\206\\\\346\\\\226\\\\271\\\\346\\\\241\\\\210.md\\""],"branch":"master"}	2026-11-19T09:52:54.193Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:d4dbefa5ede2747c39e602120c2741469130ab3e	2026-11-19T09:52:54.193Z
fact_36de321a4a7f4af38d6468948b74f088	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	1fc80b5675915db6cc16da599a13330049fd8be6	{"commit_sha":"1fc80b5675915db6cc16da599a13330049fd8be6","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T17:35:20+08:00","subject":"Add center skeleton and SQLite storage layer (T0/T1)","files_changed":[".gitignore","center/AGENTS.md","center/README.md","center/bin/center.mjs","center/package.json","center/src/init-db.mjs","center/src/schema.sql","center/src/store.mjs","center/test/store.test.mjs","client/AGENTS.md","client/README.md","client/bin/sap.mjs","client/package.json","client/src/help.mjs","client/test/cli.test.mjs","\\"docs/05_\\\\345\\\\256\\\\236\\\\346\\\\226\\\\275\\\\350\\\\256\\\\241\\\\345\\\\210\\\\222.md\\""],"branch":"master"}	2026-11-19T09:52:54.218Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:1fc80b5675915db6cc16da599a13330049fd8be6	2026-11-19T09:52:54.218Z
fact_d7e5362d1a6049d59dd0dd22e99202bb	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	7ef12a79977d98ffbdc6c73ef7fb4c7ca4c40271	{"commit_sha":"7ef12a79977d98ffbdc6c73ef7fb4c7ca4c40271","author_name":"DouLion","author_email":"11643919+DouLion@users.noreply.github.com","committed_at":"2026-11-18T16:14:50+08:00","subject":"Restructure docs into background/approach/concepts/architecture/scheme","files_changed":["README.md","\\"SuperAgentPlus/01_\\\\345\\\\256\\\\232\\\\344\\\\275\\\\215\\\\344\\\\270\\\\216\\\\346\\\\200\\\\273\\\\344\\\\275\\\\223\\\\346\\\\236\\\\204\\\\346\\\\203\\\\263.md\\"","\\"SuperAgentPlus/02_\\\\345\\\\215\\\\217\\\\344\\\\275\\\\234\\\\346\\\\262\\\\273\\\\347\\\\220\\\\206\\\\344\\\\270\\\\216\\\\347\\\\224\\\\237\\\\345\\\\221\\\\275\\\\345\\\\221\\\\250\\\\346\\\\234\\\\237.md\\"","\\"SuperAgentPlus/03_\\\\347\\\\263\\\\273\\\\347\\\\273\\\\237\\\\346\\\\236\\\\266\\\\346\\\\236\\\\204\\\\344\\\\270\\\\216\\\\345\\\\215\\\\217\\\\344\\\\275\\\\234\\\\345\\\\215\\\\217\\\\350\\\\256\\\\256.md\\"","\\"SuperAgentPlus/04_\\\\345\\\\234\\\\272\\\\346\\\\231\\\\257\\\\346\\\\216\\\\250\\\\346\\\\274\\\\224\\\\344\\\\270\\\\216\\\\345\\\\215\\\\217\\\\344\\\\275\\\\234\\\\344\\\\275\\\\223\\\\351\\\\252\\\\214.md\\"","\\"SuperAgentPlus/05_MVP\\\\344\\\\270\\\\216\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241\\\\351\\\\252\\\\214\\\\350\\\\257\\\\201\\\\350\\\\267\\\\257\\\\347\\\\272\\\\277.md\\"","\\"SuperAgentPlus/06_\\\\345\\\\267\\\\245\\\\344\\\\275\\\\234\\\\345\\\\245\\\\221\\\\347\\\\272\\\\246\\\\344\\\\270\\\\216\\\\345\\\\206\\\\263\\\\347\\\\255\\\\226\\\\346\\\\250\\\\241\\\\346\\\\235\\\\277.md\\"","\\"SuperAgentPlus/07_\\\\346\\\\200\\\\273\\\\345\\\\267\\\\245\\\\344\\\\277\\\\241\\\\346\\\\201\\\\257\\\\351\\\\232\\\\224\\\\347\\\\246\\\\273.md\\"","\\"SuperAgentPlus/08_\\\\344\\\\272\\\\221\\\\347\\\\253\\\\257\\\\344\\\\270\\\\216\\\\345\\\\215\\\\225\\\\346\\\\234\\\\272\\\\350\\\\201\\\\214\\\\350\\\\264\\\\243\\\\350\\\\276\\\\271\\\\347\\\\225\\\\214.md\\"","SuperAgentPlus/README.md","SuperAgentPlus/diagrams/architecture/architecture.html","SuperAgentPlus/diagrams/architecture/candidate.json","SuperAgentPlus/diagrams/check-docs.py","SuperAgentPlus/diagrams/document-check.json","SuperAgentPlus/diagrams/workflow/candidate.json","SuperAgentPlus/diagrams/workflow/workflow.html","\\"SuperAgentPlus/\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241\\\\346\\\\243\\\\200\\\\346\\\\237\\\\245\\\\350\\\\257\\\\264\\\\346\\\\230\\\\216.md\\"","center/AGENTS.md","center/README.md","client/AGENTS.md","client/README.md","\\"docs/00_\\\\351\\\\241\\\\271\\\\347\\\\233\\\\256\\\\350\\\\203\\\\214\\\\346\\\\231\\\\257.md\\"","\\"docs/01_\\\\350\\\\247\\\\243\\\\345\\\\206\\\\263\\\\346\\\\200\\\\235\\\\350\\\\267\\\\257.md\\"","\\"docs/02_\\\\346\\\\240\\\\270\\\\345\\\\277\\\\203\\\\346\\\\246\\\\202\\\\345\\\\277\\\\265\\\\344\\\\270\\\\216\\\\345\\\\216\\\\237\\\\345\\\\210\\\\231.md\\"","\\"docs/03_\\\\346\\\\200\\\\273\\\\344\\\\275\\\\223\\\\346\\\\236\\\\266\\\\346\\\\236\\\\204.md\\"","\\"docs/04_\\\\350\\\\257\\\\246\\\\347\\\\273\\\\206\\\\346\\\\226\\\\271\\\\346\\\\241\\\\210.md\\"","\\"docs/\\\\345\\\\244\\\\232\\\\344\\\\272\\\\272\\\\345\\\\215\\\\217\\\\344\\\\275\\\\234AI\\\\350\\\\276\\\\205\\\\345\\\\212\\\\251\\\\345\\\\274\\\\200\\\\345\\\\217\\\\221\\\\347\\\\232\\\\204\\\\346\\\\203\\\\263\\\\346\\\\263\\\\225.md\\""],"branch":"master"}	2026-11-19T09:52:54.243Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:7ef12a79977d98ffbdc6c73ef7fb4c7ca4c40271	2026-11-19T09:52:54.243Z
fact_4325d980bf114a709f383371701d2319	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	8e4f0ca0da7479bde62c3a7c438e526152a551ba	{"commit_sha":"8e4f0ca0da7479bde62c3a7c438e526152a551ba","author_name":"douliyang","author_email":"734546831@qq.com","committed_at":"2026-11-17T16:10:51+08:00","subject":"Add SuperAgentPlus cloud design docs and diagrams","files_changed":[".gitignore","README.md","\\"SuperAgentPlus/01_\\\\345\\\\256\\\\232\\\\344\\\\275\\\\215\\\\344\\\\270\\\\216\\\\346\\\\200\\\\273\\\\344\\\\275\\\\223\\\\346\\\\236\\\\204\\\\346\\\\203\\\\263.md\\"","\\"SuperAgentPlus/02_\\\\345\\\\215\\\\217\\\\344\\\\275\\\\234\\\\346\\\\262\\\\273\\\\347\\\\220\\\\206\\\\344\\\\270\\\\216\\\\347\\\\224\\\\237\\\\345\\\\221\\\\275\\\\345\\\\221\\\\250\\\\346\\\\234\\\\237.md\\"","\\"SuperAgentPlus/03_\\\\347\\\\263\\\\273\\\\347\\\\273\\\\237\\\\346\\\\236\\\\266\\\\346\\\\236\\\\204\\\\344\\\\270\\\\216\\\\345\\\\215\\\\217\\\\344\\\\275\\\\234\\\\345\\\\215\\\\217\\\\350\\\\256\\\\256.md\\"","\\"SuperAgentPlus/04_\\\\345\\\\234\\\\272\\\\346\\\\231\\\\257\\\\346\\\\216\\\\250\\\\346\\\\274\\\\224\\\\344\\\\270\\\\216\\\\345\\\\215\\\\217\\\\344\\\\275\\\\234\\\\344\\\\275\\\\223\\\\351\\\\252\\\\214.md\\"","\\"SuperAgentPlus/05_MVP\\\\344\\\\270\\\\216\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241\\\\351\\\\252\\\\214\\\\350\\\\257\\\\201\\\\350\\\\267\\\\257\\\\347\\\\272\\\\277.md\\"","\\"SuperAgentPlus/06_\\\\345\\\\267\\\\245\\\\344\\\\275\\\\234\\\\345\\\\245\\\\221\\\\347\\\\272\\\\246\\\\344\\\\270\\\\216\\\\345\\\\206\\\\263\\\\347\\\\255\\\\226\\\\346\\\\250\\\\241\\\\346\\\\235\\\\277.md\\"","\\"SuperAgentPlus/07_\\\\346\\\\200\\\\273\\\\345\\\\267\\\\245\\\\344\\\\277\\\\241\\\\346\\\\201\\\\257\\\\351\\\\232\\\\224\\\\347\\\\246\\\\273.md\\"","\\"SuperAgentPlus/08_\\\\344\\\\272\\\\221\\\\347\\\\253\\\\257\\\\344\\\\270\\\\216\\\\345\\\\215\\\\225\\\\346\\\\234\\\\272\\\\350\\\\201\\\\214\\\\350\\\\264\\\\243\\\\350\\\\276\\\\271\\\\347\\\\225\\\\214.md\\"","SuperAgentPlus/README.md","SuperAgentPlus/diagrams/architecture/architecture.html","SuperAgentPlus/diagrams/architecture/candidate.json","SuperAgentPlus/diagrams/check-docs.py","SuperAgentPlus/diagrams/document-check.json","SuperAgentPlus/diagrams/workflow/candidate.json","SuperAgentPlus/diagrams/workflow/workflow.html","\\"SuperAgentPlus/\\\\350\\\\256\\\\276\\\\350\\\\256\\\\241\\\\346\\\\243\\\\200\\\\346\\\\237\\\\245\\\\350\\\\257\\\\264\\\\346\\\\230\\\\216.md\\""],"branch":"master"}	2026-11-19T09:52:54.266Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:8e4f0ca0da7479bde62c3a7c438e526152a551ba	2026-11-19T09:52:54.266Z
fact_e0ea0be3c9764f0f8ff4d60d52c2c340	prj_cbc7f98fa1aa4512940854c7c8056e9a	repo_4995e4ee14434cdf916a4524eb760ad2	git	commit	e2ca9100db605053913b6f9c0941a5d75b90afb3	{"commit_sha":"e2ca9100db605053913b6f9c0941a5d75b90afb3","author_name":"DouLion","author_email":"734546831@qq.com","committed_at":"2026-11-17T16:07:59+08:00","subject":"Initial commit","files_changed":["LICENSE","README.md"],"branch":"master"}	2026-11-19T09:52:54.287Z	\N	git:commit:repo_4995e4ee14434cdf916a4524eb760ad2:e2ca9100db605053913b6f9c0941a5d75b90afb3	2026-11-19T09:52:54.287Z
fact_7e42f9511a6048ac99c4dbf4c9c96090	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	48c159f291b391f8bd6128139228f2714cecfb1a	{"commit_sha":"48c159f291b391f8bd6128139228f2714cecfb1a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-21T18:12:00+08:00","subject":"feat(results): 成果管理闭环，补充参数说明与临时产物规则","files_changed":[".gitignore","AGENTS.md","GOALS.md","docs/model-rainfall-routing-output.md","docs/params-csv-reference.md","functions.yaml","server-py/calc_unit/params_descriptions.json","server-py/routers/calc_results.py","server-py/tests/test_result_management.py","www/src/api/calcResults.js","www/src/components/css/results-management.css","www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:14.986Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:48c159f291b391f8bd6128139228f2714cecfb1a	2026-12-22T11:54:14.986Z
fact_472655440de142e598877a6cb35aadad	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	7237bd3b582ce267aea5a610923bd367cb957108	{"commit_sha":"7237bd3b582ce267aea5a610923bd367cb957108","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-21T14:28:11+08:00","subject":"perf(sim): 并行计算准备与成果保存并强制重建方案参数","files_changed":["functions.yaml","server-py/core/executor_stvs.py","server-py/core/executor_stvs_async.py","server-py/core/plan_materialize.py","server-py/routers/calc_results.py","server-py/routers/design_flood.py","server-py/routers/river_map.py","server-py/routers/simu_data/common.py","server-py/tests/test_plan_executor_stvs.py","server-py/tests/test_plan_executor_stvs_async.py","server-py/tests/test_plan_materialize.py","server-py/tests/test_risk_cache_invalidation.py","server-py/tests/test_run_prep_progress.py","server-py/utils/precip_adapter.py","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:15.009Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:7237bd3b582ce267aea5a610923bd367cb957108	2026-12-22T11:54:15.009Z
fact_1d20bb505c99406f9b71360787eb5e05	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0eb298adc22fbaeb7b16db32db2bd6da8c135157	{"commit_sha":"0eb298adc22fbaeb7b16db32db2bd6da8c135157","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-21T10:32:50+08:00","subject":"chore: 归档新疆离线雨水情方案目标与功能记录","files_changed":["GOALS.md","functions.yaml"],"branch":"master"}	2026-12-22T11:54:15.024Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0eb298adc22fbaeb7b16db32db2bd6da8c135157	2026-12-22T11:54:15.024Z
fact_272930b7c7f7410c8ba070f300f25d93	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0d6d30d6e052031068bbb54d56ae83976a5b20be	{"commit_sha":"0d6d30d6e052031068bbb54d56ae83976a5b20be","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-21T10:32:50+08:00","subject":"feat(diag): 新增单元内 upst_inflow 回环检查插件","files_changed":["server-py/diag/builtin/upst_inflow_cycle.py"],"branch":"master"}	2026-12-22T11:54:15.039Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0d6d30d6e052031068bbb54d56ae83976a5b20be	2026-12-22T11:54:15.039Z
fact_0305f882faac441cb802449a3b857724	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	43fbe0086d5a7f27c6f6b3a7effc2cb7ec1cd918	{"commit_sha":"43fbe0086d5a7f27c6f6b3a7effc2cb7ec1cd918","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-21T10:32:48+08:00","subject":"docs(model): 补充模型使用说明与 chan_type 类型表，修复容器文档挂载","files_changed":["docker/docker-compose.arm64.yml","docker/docker-compose.backend.yml","docker/docker-compose.hn43.yml","docker/docker-compose.host.yml","docker/docker-compose.yml","docs/model-guide.md","docs/model-rainfall-routing-output.md","docs/model-theory.md"],"branch":"master"}	2026-12-22T11:54:15.055Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:43fbe0086d5a7f27c6f6b3a7effc2cb7ec1cd918	2026-12-22T11:54:15.055Z
fact_891bec16bbbf43089c285f39a7f33d2c	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	1f0c326df159f5ef92369646d3ee455f9732ac66	{"commit_sha":"1f0c326df159f5ef92369646d3ee455f9732ac66","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-21T10:32:46+08:00","subject":"fix(results): 快照 output_* 兼容、退出单元选中与雨量点缩放分级","files_changed":["docs/database-schema.md","server-py/routers/calc_results.py","server-py/routers/simu_data/unified.py","www/src/components/css/results-management.css","www/src/components/map/MapView.vue","www/src/components/map/rainStyle.js","www/src/components/results/ResultsManagement.vue","www/src/components/results/ResultsMap.vue","www/src/styles/tokens.generated.css","www/tests/rainStyle.test.mjs","www/tokens/primitive.json"],"branch":"master"}	2026-12-22T11:54:15.070Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:1f0c326df159f5ef92369646d3ee455f9732ac66	2026-12-22T11:54:15.070Z
fact_61087c5193b2491e83917686433039fc	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	a3cdaf8c89db287670e43ad63fd3707cef0bf7af	{"commit_sha":"a3cdaf8c89db287670e43ad63fd3707cef0bf7af","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-21T10:32:41+08:00","subject":"fix(plan): 统一新方案预热期口径并并行物化/绑定 HRU","files_changed":["server-py/core/plan_materialize.py","server-py/core/plans.py","server-py/routers/calc_plan.py","server-py/routers/plans_v2.py","www/src/components/simulation/CalcPlanList.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:15.085Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:a3cdaf8c89db287670e43ad63fd3707cef0bf7af	2026-12-22T11:54:15.085Z
fact_ba49a77e841f4186b5b592c62e1866b3	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	11f6170969a072c8de191f3b44f35fab6900c3bc	{"commit_sha":"11f6170969a072c8de191f3b44f35fab6900c3bc","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-21T10:32:38+08:00","subject":"fix(calc_unit): 成果流量统一只读 outlet.csv 的 qcms","files_changed":["server-py/calc_unit/calc_unit_model.py","server-py/calc_unit/outlet_reader.py","server-py/calc_unit/tests/test_outlet_reader.py","server-py/core/executor_stvs.py","server-py/core/executor_stvs_async.py","server-py/simu/flow_extractor.py","server-py/simu_task/flow_extract.py","server-py/tests/test_plan_executor_stvs.py","server-py/tests/test_plan_executor_stvs_async.py"],"branch":"master"}	2026-12-22T11:54:15.099Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:11f6170969a072c8de191f3b44f35fab6900c3bc	2026-12-22T11:54:15.099Z
fact_8c393df488524847a936091f1d75e475	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	c2901baeae699a4e2653496cfe550623b5ce4ac9	{"commit_sha":"c2901baeae699a4e2653496cfe550623b5ce4ac9","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-18T11:51:55+08:00","subject":"feat(mcp): 工作区共享记忆按需检索与知识迁移","files_changed":["AGENTS.md","GOALS.md","functions.yaml","server-py/AGENTS.md","server-py/calc_unit/AGENTS.md","tools/skby2-workspace-memory/README.md","www/AGENTS.md"],"branch":"master"}	2026-12-22T11:54:15.113Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:c2901baeae699a4e2653496cfe550623b5ce4ac9	2026-12-22T11:54:15.113Z
fact_9120fbeda71e4f4d802d03741da5ebf3	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	841f5b8264ee7652571ff234b7f4a507409db28a	{"commit_sha":"841f5b8264ee7652571ff234b7f4a507409db28a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-18T11:45:38+08:00","subject":"feat(calc_unit): 方案/成果/拓扑累积更新与QJ通道映射修复","files_changed":[".gitignore","AGENTS.md","GOALS.md","config.example/README.md","config.example/precip.json","docs/engineering-and-resobs.md","docs/map-layers.md","docs/model-guide.md","docs/offline-water-db.md","docs/third-api-stapi.md","\\"docs/\\\\346\\\\226\\\\271\\\\346\\\\241\\\\210CONFIG_JSON\\\\347\\\\273\\\\223\\\\346\\\\236\\\\204.md\\"","functions.yaml","precip-py/AGENTS.md","precip-py/adapters/db_adapter.py","precip-py/adapters/stapi_adapter.py","precip-py/db.py","precip-py/main.py","precip-py/paths.py","precip-py/stations.py","precip-py/unit_precip.py","server-py/AGENTS.md","server-py/calc_unit/calc_unit_model.py","server-py/calc_unit/db_access.py","server-py/calc_unit/diagram.py","server-py/calc_unit/event_package.py","server-py/core/executor_stvs.py","server-py/core/executor_stvs_async.py","server-py/core/plan_schema.py","server-py/db_provider/__init__.py","server-py/db_provider/extra_geo.py","server-py/db_provider/station_bind.py","server-py/ops/builtin/sync_station_bind.py","server-py/ops/runner.py","server-py/routers/base_data.py","server-py/routers/calc_results.py","server-py/routers/calc_unit.py","server-py/routers/calc_unit_diagram.py","server-py/routers/data_io.py","server-py/routers/data_mgmt.py","server-py/routers/design_flood.py","server-py/routers/model_io.py","server-py/routers/resobs.py","server-py/routers/river_map.py","server-py/routers/simu_data/common.py","server-py/routers/stations.py","server-py/routers/unitops.py","server-py/routers/wata.py","server-py/scripts/build_offline_water_db.py","server-py/scripts/run_unit_plugin_par.py","server-py/simu/flow_extractor.py","server-py/simu/risk_process.py","server-py/simu_task/flow_extract.py","server-py/tests/test_db_provider_station_bind.py","server-py/tests/test_fore_rain_adjust.py","server-py/tests/test_resobs_api.py","server-py/tests/test_station_source_convergence.py","server-py/unitcore/pool.py","server-py/utils/precip_adapter.py","server-py/utils/unit_stats.py","tools/skby2-workspace-memory/README.md","tools/skby2-workspace-memory/dsh-bundle/README.md","tools/skby2-workspace-memory/dsh-bundle/cordis.patch.yml","tools/skby2-workspace-memory/dsh-bundle/icon.svg","tools/skby2-workspace-memory/dsh-bundle/locale/en.json","tools/skby2-workspace-memory/dsh-bundle/locale/zh.json","tools/skby2-workspace-memory/dsh-bundle/package.json","tools/skby2-workspace-memory/server/workspace_memory_mcp.py","tools/skby2-workspace-memory/tests/test_workspace_memory_mcp.py","www/AGENTS.md","www/src/api/calcResults.js","www/src/api/resobs.js","www/src/components/css/DataBrowse.css","www/src/components/css/DiagVerify.css","www/src/components/css/FieldPolicy.css","www/src/components/css/FullSimulation.css","www/src/components/css/ScenarioWorkspace.css","www/src/components/css/SimuTaskPanel.css","www/src/components/css/TopNav.css","www/src/components/css/calc-plan.css","www/src/components/css/data-browse.css","www/src/components/css/data-mgmt.css","www/src/components/css/import-export.css","www/src/components/css/op-log.css","www/src/components/css/results-management.css","www/src/components/css/scenario-overview.css","www/src/components/css/sim-header.css","www/src/components/css/toolbox-panel.css","www/src/components/css/unit-diagram.css","www/src/components/data/DesignFloodPanel.vue","www/src/components/data/DiagPlugins.vue","www/src/components/data/DiagVerify.vue","www/src/components/data/RegionManagement.vue","www/src/components/data/ShpImport.vue","www/src/components/data/ToolboxPanel.vue","www/src/components/data/UnitImport.vue","www/src/components/data/UnitOps.vue","www/src/components/engineering/EngineeringManagement.vue","www/src/components/engineering/EngineeringMap.vue","www/src/components/engineering/engineering-management.css","www/src/components/map/TopNav.vue","www/src/components/map/mapLayers.js","www/src/components/models/ModelManagement.vue","www/src/components/plans/AuditPanel.vue","www/src/components/plans/ManualFlowEditor.vue","www/src/components/plans/PlanMap.vue","www/src/components/plans/PlanV2Page.vue","www/src/components/results/ResultsManagement.vue","www/src/components/results/ResultsMap.vue","www/src/components/results/ResultsPlayer.vue","www/src/components/results/ResultsProcess.vue","www/src/components/results/resultsShared.js","www/src/components/simulation/CalcResultCompare.vue","www/src/components/simulation/ErrorCheckPanel.vue","www/src/components/simulation/FullSimulation.vue","www/src/components/simulation/SimHeader.vue"],"branch":"master"}	2026-12-22T11:54:15.127Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:841f5b8264ee7652571ff234b7f4a507409db28a	2026-12-22T11:54:15.127Z
fact_41c6794379034bbda3ec7c81718866d1	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ade26d75bb2eaa00479499b056fa6459bcd14bc9	{"commit_sha":"ade26d75bb2eaa00479499b056fa6459bcd14bc9","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:35:48+08:00","subject":"docs: record reservoir flow source config","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.421Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ade26d75bb2eaa00479499b056fa6459bcd14bc9	2026-12-22T11:54:16.421Z
fact_f5dcfa0311c347bfb4e2c877ddf304a6	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	541ed579e52aa0d7caa7fde67920443f51e03f55	{"commit_sha":"541ed579e52aa0d7caa7fde67920443f51e03f55","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-15T09:41:39+08:00","subject":"feat(sim): route /skby/simulate; single rain playback drives river-alert breathing/highlight","files_changed":["server-py/routers/simu_data/unified.py","www/src/App.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:15.157Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:541ed579e52aa0d7caa7fde67920443f51e03f55	2026-12-22T11:54:15.157Z
fact_15e01030be874d5a8d4f30b2fac944f6	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	925af06961988094a5c8b2db55debe82b2fe7313	{"commit_sha":"925af06961988094a5c8b2db55debe82b2fe7313","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T19:33:52+08:00","subject":"fix(results): keep previous alert data while reloading window/cumulative; avoid map flash on player option switch","files_changed":["www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:15.173Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:925af06961988094a5c8b2db55debe82b2fe7313	2026-12-22T11:54:15.173Z
fact_48101e4203f542ada5cbaef144babfdb	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	31c83d86f9930d9c7a170f6e642759b8d1f83116	{"commit_sha":"31c83d86f9930d9c7a170f6e642759b8d1f83116","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T19:31:20+08:00","subject":"feat(results): per-frame rainfall gauge points queried from backend (window/cumulative) on results-v2","files_changed":["server-py/routers/calc_results.py","www/src/api/calcResults.js","www/src/components/results/ResultsManagement.vue","www/src/components/results/ResultsMap.vue"],"branch":"master"}	2026-12-22T11:54:15.189Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:31c83d86f9930d9c7a170f6e642759b8d1f83116	2026-12-22T11:54:15.189Z
fact_34b89748b47340a0b48ecd9ea2ea005f	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	2a2a3c6f090788d592adbc30057a66ee706e0539	{"commit_sha":"2a2a3c6f090788d592adbc30057a66ee706e0539","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T19:26:51+08:00","subject":"feat(results): do not preselect a unit; project view shows unit-level alerts, player uses project timeline","files_changed":["www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:15.205Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:2a2a3c6f090788d592adbc30057a66ee706e0539	2026-12-22T11:54:15.205Z
fact_2948372899ae44bba766c5ea1203c07b	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	03d4427b0d792f48a956ba3316461519bc5e4b30	{"commit_sha":"03d4427b0d792f48a956ba3316461519bc5e4b30","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T19:24:31+08:00","subject":"fix(results-map): reserve red for river alerts; outlet marker uses neutral color","files_changed":["www/src/components/css/results-management.css","www/src/components/results/ResultsMap.vue"],"branch":"master"}	2026-12-22T11:54:15.220Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:03d4427b0d792f48a956ba3316461519bc5e4b30	2026-12-22T11:54:15.220Z
fact_245e13b1dfc34129bd937582e346d7cc	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	b23a98e9c5bbb3afec55311c320a72f2ea4b3848	{"commit_sha":"b23a98e9c5bbb3afec55311c320a72f2ea4b3848","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T19:16:44+08:00","subject":"feat(results): drive river-alert flashing from single player; unit-level by default, reach-level when unit picked","files_changed":["server-py/routers/calc_results.py","server-py/simu/risk_process.py","www/src/api/calcResults.js","www/src/components/results/ResultsManagement.vue","www/src/components/results/ResultsMap.vue","www/src/components/results/ResultsPlayer.vue"],"branch":"master"}	2026-12-22T11:54:15.236Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:b23a98e9c5bbb3afec55311c320a72f2ea4b3848	2026-12-22T11:54:15.236Z
fact_47b087d854b040e5b69fd28d29ab700a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	87328135768e517fb86308477adaa7926ce4526a	{"commit_sha":"87328135768e517fb86308477adaa7926ce4526a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T19:09:59+08:00","subject":"feat(results): auto-select first result when none selected","files_changed":["www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:15.251Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:87328135768e517fb86308477adaa7926ce4526a	2026-12-22T11:54:15.251Z
fact_807e8a9b827b41b396147609f33afcc9	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	98e3f6c81901602a03e49e804509eee59c039300	{"commit_sha":"98e3f6c81901602a03e49e804509eee59c039300","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T19:09:11+08:00","subject":"feat: river-alert process panel with window/cumulative on results-v2 and simulate-all","files_changed":["server-py/routers/calc_results.py","server-py/routers/simu_data/unified.py","server-py/simu/risk_process.py","www/src/api/calcResults.js","www/src/components/css/results-management.css","www/src/components/results/ResultsManagement.vue","www/src/components/shared/RiskProcessPanel.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:15.265Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:98e3f6c81901602a03e49e804509eee59c039300	2026-12-22T11:54:15.265Z
fact_58e87dd5a64c416aa717b2a6c066514c	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	c0ca2ab89274e430fdd13733050c0c55670d3eb7	{"commit_sha":"c0ca2ab89274e430fdd13733050c0c55670d3eb7","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:59:51+08:00","subject":"feat(plans-ui): move delete action to config footer; drop 可删 tag from plan tree","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.279Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:c0ca2ab89274e430fdd13733050c0c55670d3eb7	2026-12-22T11:54:15.279Z
fact_e56d685e1e9d4394837ea8f4ed98a838	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	f6ace8f1f1786315960b7fd16a6a3a105d85ef1c	{"commit_sha":"f6ace8f1f1786315960b7fd16a6a3a105d85ef1c","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:46:47+08:00","subject":"fix(results-ui): wrap nearby station chips instead of horizontal scroll","files_changed":["www/src/components/css/results-management.css"],"branch":"master"}	2026-12-22T11:54:15.294Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:f6ace8f1f1786315960b7fd16a6a3a105d85ef1c	2026-12-22T11:54:15.294Z
fact_7774813caf2e4d74a9f041d8dd210eee	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	710c142767df0b1291df5c2ab224a6899e380899	{"commit_sha":"710c142767df0b1291df5c2ab224a6899e380899","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:44:58+08:00","subject":"fix(results): clarify entity note; current-unit node/river curves come from result snapshots","files_changed":["www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:15.308Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:710c142767df0b1291df5c2ab224a6899e380899	2026-12-22T11:54:15.308Z
fact_a623da348deb4ee7b43ce1748699624a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ce12bd5191a761b17720d37d7a64e71717674774	{"commit_sha":"ce12bd5191a761b17720d37d7a64e71717674774","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:42:03+08:00","subject":"fix(results): results-v2 uses snapshot reach/node series when entity selected; resObs flow is QJ m3/s (unit cms)","files_changed":["server-py/core/executor_stvs.py","server-py/routers/calc_results.py","www/src/api/calcResults.js","www/src/api/resultMgmt.js","www/src/components/plans/PlanV2Page.vue","www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:15.322Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ce12bd5191a761b17720d37d7a64e71717674774	2026-12-22T11:54:15.322Z
fact_ab213562c38b4f829251d53e07f3b097	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ecded9947982707475f855a48c64434051df3f65	{"commit_sha":"ecded9947982707475f855a48c64434051df3f65","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:23:51+08:00","subject":"fix(results): compare river reach series by rvcd instead of outlet total; pass rvcd from compare","files_changed":["server-py/routers/calc_results.py","www/src/api/calcResults.js","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:15.336Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ecded9947982707475f855a48c64434051df3f65	2026-12-22T11:54:15.336Z
fact_43e1f261f1d14508b5501cf0ec9b4f47	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	1950fefe1510cff852887dabcb45bb929e1b7ee5	{"commit_sha":"1950fefe1510cff852887dabcb45bb929e1b7ee5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:15:14+08:00","subject":"feat(scripts): 站表重建支持 --fetch-out/--from-file 两步走","files_changed":["docs/third-api-stapi.md","server-py/scripts/rebuild_st_stbprp_json.py"],"branch":"master"}	2026-12-22T11:54:15.351Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:1950fefe1510cff852887dabcb45bb929e1b7ee5	2026-12-22T11:54:15.351Z
fact_2a0f0de7142548949eba8cdde397a279	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	3d64dde11c0c5cbfcf8f04a9ce0577fd9af5f9d0	{"commit_sha":"3d64dde11c0c5cbfcf8f04a9ce0577fd9af5f9d0","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:11:08+08:00","subject":"fix(scripts): ST_STBPRP_B.json 改为从 stThirdApi 站表接口重建","files_changed":["docs/third-api-stapi.md","server-py/scripts/rebuild_st_stbprp_json.py"],"branch":"master"}	2026-12-22T11:54:15.368Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:3d64dde11c0c5cbfcf8f04a9ce0577fd9af5f9d0	2026-12-22T11:54:15.368Z
fact_8115df111a4b4d6a89769affbd937825	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	fd9e664c0de8ddc56499396e4b86bd1f9928e4b3	{"commit_sha":"fd9e664c0de8ddc56499396e4b86bd1f9928e4b3","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:07:23+08:00","subject":"feat(scripts): 新增全新疆站表 ST_STBPRP_B.json 重建脚本","files_changed":["docs/third-api-stapi.md","precip-py/stations.py","server-py/scripts/rebuild_st_stbprp_json.py"],"branch":"master"}	2026-12-22T11:54:15.383Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:fd9e664c0de8ddc56499396e4b86bd1f9928e4b3	2026-12-22T11:54:15.383Z
fact_55bef6ca3d42431f94613e22b6d43c7a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	17e075ccc53ddc873dc3615291bd7b9174dbab3d	{"commit_sha":"17e075ccc53ddc873dc3615291bd7b9174dbab3d","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:06:07+08:00","subject":"fix(plans): keep concrete time out of plan RIVL_FLOW; drop btm/etm and apply values-only series at run","files_changed":["server-py/core/executor_stvs.py","www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.400Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:17e075ccc53ddc873dc3615291bd7b9174dbab3d	2026-12-22T11:54:15.400Z
fact_433c9b64e566482c85486ec0abc23534	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	1e0b891bdd9e01f820f4eef811e6c6707b36b87c	{"commit_sha":"1e0b891bdd9e01f820f4eef811e6c6707b36b87c","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:05:56+08:00","subject":"feat(precip): 站表合并全新疆并新增 stThirdApi（stapi）模式","files_changed":["config.example/precip.json","docs/third-api-stapi.md","functions.yaml","precip-py/adapters/__init__.py","precip-py/adapters/db_adapter.py","precip-py/adapters/stapi_adapter.py","precip-py/main.py","precip-py/paths.py","precip-py/stations.py"],"branch":"master"}	2026-12-22T11:54:15.414Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:1e0b891bdd9e01f820f4eef811e6c6707b36b87c	2026-12-22T11:54:15.414Z
fact_015f54dd5fab4b53af73a3106466ca5e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	5735ca25264b980b1ecc3113114e589f73ac5cf6	{"commit_sha":"5735ca25264b980b1ecc3113114e589f73ac5cf6","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T18:04:57+08:00","subject":"fix(plans-ui): keep reach inflow in resObs step; upstream step only edits inflow source","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.428Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:5735ca25264b980b1ecc3113114e589f73ac5cf6	2026-12-22T11:54:15.428Z
fact_497bc8963c6d4f0da579317341906c8f	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	24a293c3d1856a45b59b7a44b8e44bb58a7673dd	{"commit_sha":"24a293c3d1856a45b59b7a44b8e44bb58a7673dd","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T17:57:11+08:00","subject":"fix(plans-ui): keep resObs bind/draft buttons always clickable; queue repeated binds","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.444Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:24a293c3d1856a45b59b7a44b8e44bb58a7673dd	2026-12-22T11:54:15.444Z
fact_6315e7e1f77e4c1ca4cdf421ad563d4a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	f19603810994c0fd93e37ec6b9dea6f9a19e1c99	{"commit_sha":"f19603810994c0fd93e37ec6b9dea6f9a19e1c99","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T17:26:18+08:00","subject":"fix(calc_unit+plans): sync scenario params only when base changes; unblock resObs binding button","files_changed":["server-py/calc_unit/calc_unit_model.py","www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.460Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:f19603810994c0fd93e37ec6b9dea6f9a19e1c99	2026-12-22T11:54:15.460Z
fact_ce8f9053a13949578693f48acf1e5a0f	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	50a6e63345ae02d5f856c3abafdbd79beb2725d3	{"commit_sha":"50a6e63345ae02d5f856c3abafdbd79beb2725d3","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T17:13:32+08:00","subject":"chore: record completed features and drop finished goal","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:15.475Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:50a6e63345ae02d5f856c3abafdbd79beb2725d3	2026-12-22T11:54:15.475Z
fact_c82410d45da84a5295c014b161bbf2d2	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	1a303d06a61b456c5d9ade59f9b63236bf5e91e0	{"commit_sha":"1a303d06a61b456c5d9ade59f9b63236bf5e91e0","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T17:13:32+08:00","subject":"feat(plans-ui): rain tabs with manual hyetograph editor and reach inflow (RIVL_FLOW) editing","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.490Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:1a303d06a61b456c5d9ade59f9b63236bf5e91e0	2026-12-22T11:54:15.490Z
fact_489cafff63e64854af5b8bc26377178f	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	2dff2c3436f4611e498edf599883124ba4dc1fca	{"commit_sha":"2dff2c3436f4611e498edf599883124ba4dc1fca","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T17:13:32+08:00","subject":"feat(home): query params and results by plan or result snapshot","files_changed":["www/src/App.vue","www/src/api/calcPlan.js","www/src/api/calcResults.js","www/src/components/css/InfoPanel.css","www/src/components/css/ParamsPanel.css","www/src/components/css/ResultPanel.css","www/src/components/info/InfoPanel.vue","www/src/components/params/ParamsPanel.vue","www/src/components/result/ResultPanel.vue","www/src/components/shared/VtEditor.vue"],"branch":"master"}	2026-12-22T11:54:15.504Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:2dff2c3436f4611e498edf599883124ba4dc1fca	2026-12-22T11:54:15.504Z
fact_83a10e9766fe4d05b9dfecafc6d60b11	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	96f76caa2c5276ef0c7b1f277a1f99ab7b17543b	{"commit_sha":"96f76caa2c5276ef0c7b1f277a1f99ab7b17543b","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T17:13:32+08:00","subject":"feat(plans): split plan config into PLAN_V2_R columns; materialize params; run with new keys and reach inflow","files_changed":["docs/database-schema.md","docs/engineering-and-resobs.md","\\"docs/\\\\346\\\\226\\\\271\\\\346\\\\241\\\\210CONFIG_JSON\\\\347\\\\273\\\\223\\\\346\\\\236\\\\204.md\\"","server-py/calc_unit/calc_unit_model.py","server-py/core/executor_stvs.py","server-py/core/executor_stvs_async.py","server-py/core/plan_materialize.py","server-py/core/plan_schema.py","server-py/core/plans.py","server-py/routers/calc_plan.py","server-py/routers/calc_results.py","server-py/routers/data_mgmt.py","server-py/routers/plans_v2.py","server-py/routers/resobs.py","server-py/simu/inflow_builder.py","server-py/tests/test_plans_v2.py"],"branch":"master"}	2026-12-22T11:54:15.518Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:96f76caa2c5276ef0c7b1f277a1f99ab7b17543b	2026-12-22T11:54:15.518Z
fact_7edbc05c711640b8991bcbd5363ea4d8	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	90695a92085aee2534c9090832ccf676cff3dd29	{"commit_sha":"90695a92085aee2534c9090832ccf676cff3dd29","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T17:13:31+08:00","subject":"fix(core): dedupe principals and make principal creation idempotent","files_changed":["server-py/core/store.py"],"branch":"master"}	2026-12-22T11:54:15.533Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:90695a92085aee2534c9090832ccf676cff3dd29	2026-12-22T11:54:15.533Z
fact_6b5e8409dbd9432cae81dcb40544165c	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	e1624fe35fc2a0a6b3ecccd9a01a16ab6f96919a	{"commit_sha":"e1624fe35fc2a0a6b3ecccd9a01a16ab6f96919a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T14:23:53+08:00","subject":"feat(sim): shift rain window by plan warm-up period","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:15.546Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:e1624fe35fc2a0a6b3ecccd9a01a16ab6f96919a	2026-12-22T11:54:15.546Z
fact_93e0ea69c3a84897b004a42849975f45	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	efede333c6740ee2a63c86f65def551f2978cb61	{"commit_sha":"efede333c6740ee2a63c86f65def551f2978cb61","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T14:23:12+08:00","subject":"feat(plans): expose V2 plans in calculation plan list","files_changed":["server-py/routers/calc_plan.py"],"branch":"master"}	2026-12-22T11:54:15.561Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:efede333c6740ee2a63c86f65def551f2978cb61	2026-12-22T11:54:15.561Z
fact_d845565e60324985ae6502d32fc991ca	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	7533debdadbf7fffcb68a92fc8451c1db477ce88	{"commit_sha":"7533debdadbf7fffcb68a92fc8451c1db477ce88","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T14:12:47+08:00","subject":"fix(calc_unit): preserve resObs bindings and apply constant outflow units","files_changed":["server-py/calc_unit/calc_unit_model.py","server-py/routers/resobs.py"],"branch":"master"}	2026-12-22T11:54:15.578Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:7533debdadbf7fffcb68a92fc8451c1db477ce88	2026-12-22T11:54:15.578Z
fact_23294121f9e04ce18dc31740858be96c	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	eaf4b123463e56126841ca0aa5ea14b941a0da08	{"commit_sha":"eaf4b123463e56126841ca0aa5ea14b941a0da08","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T14:02:30+08:00","subject":"fix(plans): load resObs time axis when entering step","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.594Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:eaf4b123463e56126841ca0aa5ea14b941a0da08	2026-12-22T11:54:15.594Z
fact_646e8d8dd1fa4756a7edcd0490aacafc	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	db79a52678a1ea02d037d333aa902e2608c8acf0	{"commit_sha":"db79a52678a1ea02d037d333aa902e2608c8acf0","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:58:40+08:00","subject":"feat(plans): support multiple resObs bindings and rename inflow step","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.609Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:db79a52678a1ea02d037d333aa902e2608c8acf0	2026-12-22T11:54:15.609Z
fact_ede7f64a1d4e4bcd97997be0e2bd8541	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	63a95fbb301d04d36a6f6fdb35fa94b959166ab5	{"commit_sha":"63a95fbb301d04d36a6f6fdb35fa94b959166ab5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:53:54+08:00","subject":"fix(plans): never draw scope outline over engineering boundary","files_changed":["www/src/components/plans/PlanMap.vue"],"branch":"master"}	2026-12-22T11:54:15.626Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:63a95fbb301d04d36a6f6fdb35fa94b959166ab5	2026-12-22T11:54:15.626Z
fact_166bd3dc568c49e3b3b6cda191db9658	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	df66f4237b6ffc4be80bb81862e3aa78d5beab90	{"commit_sha":"df66f4237b6ffc4be80bb81862e3aa78d5beab90","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:53:18+08:00","subject":"fix(plans): hide current unit outline for single-unit scope","files_changed":["www/src/components/plans/PlanMap.vue"],"branch":"master"}	2026-12-22T11:54:15.644Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:df66f4237b6ffc4be80bb81862e3aa78d5beab90	2026-12-22T11:54:15.644Z
fact_8520fb16d295471e89f48bceb18d17ea	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0ea562306f06d60eabb4fc54a1c973a9020138c7	{"commit_sha":"0ea562306f06d60eabb4fc54a1c973a9020138c7","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:44:30+08:00","subject":"fix(plans): hide duplicate scope outline when boundary exists","files_changed":["www/src/components/plans/PlanMap.vue"],"branch":"master"}	2026-12-22T11:54:15.659Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0ea562306f06d60eabb4fc54a1c973a9020138c7	2026-12-22T11:54:15.659Z
fact_cb2386370c7a4a27a0c97f0ce1bbf6ca	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	c931a8c349dcf999cf24b68d191d7693d00059df	{"commit_sha":"c931a8c349dcf999cf24b68d191d7693d00059df","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:40:39+08:00","subject":"fix(plans): resolve resObs offsets from scenario time axis","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.673Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:c931a8c349dcf999cf24b68d191d7693d00059df	2026-12-22T11:54:15.673Z
fact_35f386b977fb46e0a67b7e6537a09928	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	1e8770fedcebcbe223b83d734ddec608d940a544	{"commit_sha":"1e8770fedcebcbe223b83d734ddec608d940a544","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:37:39+08:00","subject":"fix(plans): avoid edit wizard setup initialization error","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.691Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:1e8770fedcebcbe223b83d734ddec608d940a544	2026-12-22T11:54:15.691Z
fact_7d2d73c7dc7a4b47ae9cc728e43de29b	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	a13ecba04809fa8d38d557370acb8245a151f934	{"commit_sha":"a13ecba04809fa8d38d557370acb8245a151f934","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:36:46+08:00","subject":"feat(plans): stepwise editing with resObs step","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.706Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:a13ecba04809fa8d38d557370acb8245a151f934	2026-12-22T11:54:15.706Z
fact_ca7b7c3f81fa45cdab1bfb9f1d22468d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	146c51855affd5d000927bdb79ee333a4391fbb0	{"commit_sha":"146c51855affd5d000927bdb79ee333a4391fbb0","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:31:50+08:00","subject":"feat(plans): relative T offsets for resObs inflow","files_changed":["server-py/routers/resobs.py","www/src/api/planResobs.js","www/src/components/plans/ManualFlowEditor.vue","www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.721Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:146c51855affd5d000927bdb79ee333a4391fbb0	2026-12-22T11:54:15.721Z
fact_7af32ac4735147369d39ca3e3bac4b01	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	eab9bdc0e94850b42bae669d39b28d59df50ae4d	{"commit_sha":"eab9bdc0e94850b42bae669d39b28d59df50ae4d","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:26:30+08:00","subject":"feat(plans): constant and hand-drawn resObs inflow","files_changed":["server-py/routers/resobs.py","www/src/api/planResobs.js","www/src/components/plans/ManualFlowEditor.vue","www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.735Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:eab9bdc0e94850b42bae669d39b28d59df50ae4d	2026-12-22T11:54:15.735Z
fact_847f1ed6c9184f988fcbaa53295e7d44	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	b89826856ad1931a32ee9fb9b755192347bf301e	{"commit_sha":"b89826856ad1931a32ee9fb9b755192347bf301e","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:21:26+08:00","subject":"fix(results): reset flow axis when design flood hidden","files_changed":["www/src/components/results/ResultsProcess.vue"],"branch":"master"}	2026-12-22T11:54:15.749Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:b89826856ad1931a32ee9fb9b755192347bf301e	2026-12-22T11:54:15.749Z
fact_2866efe25efb4a688816e1af85e35959	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	2c11bef55de3cc39f1d7f4b6ec8156b0a34eb921	{"commit_sha":"2c11bef55de3cc39f1d7f4b6ec8156b0a34eb921","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T13:20:40+08:00","subject":"feat(ui): toggle design flood indicator","files_changed":["www/src/components/css/RiverHydroModal.css","www/src/components/css/results-management.css","www/src/components/results/ResultsManagement.vue","www/src/components/shared/RiverHydroModal.vue"],"branch":"master"}	2026-12-22T11:54:15.763Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:2c11bef55de3cc39f1d7f4b6ec8156b0a34eb921	2026-12-22T11:54:15.763Z
fact_ffee52b45f4b4f8a9d7f350eb1d588f6	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	458e5a6380886857b48afaf85fde456c8024578a	{"commit_sha":"458e5a6380886857b48afaf85fde456c8024578a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:44:10+08:00","subject":"fix(map): expose design flood thresholds on river features","files_changed":["server-py/routers/river_map.py","www/src/components/map/MapView.vue"],"branch":"master"}	2026-12-22T11:54:15.777Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:458e5a6380886857b48afaf85fde456c8024578a	2026-12-22T11:54:15.777Z
fact_819351876bf04c819611b2966abcaba5	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0063441961db74db4929755f1653862e3a68df8d	{"commit_sha":"0063441961db74db4929755f1653862e3a68df8d","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:40:16+08:00","subject":"docs: record per-instance risk threshold config","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:15.792Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0063441961db74db4929755f1653862e3a68df8d	2026-12-22T11:54:15.792Z
fact_1f0b8b610b414598ad22bfed73212349	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	972bcdb9e91c3d3c1ca2a6ca51c77adb72f9876a	{"commit_sha":"972bcdb9e91c3d3c1ca2a6ca51c77adb72f9876a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:40:12+08:00","subject":"feat(risk): configure color thresholds per instance","files_changed":["server-py/routers/design_flood.py","server-py/routers/river_map.py","www/src/api/designFlood.js","www/src/components/data/DesignFloodPanel.vue"],"branch":"master"}	2026-12-22T11:54:15.806Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:972bcdb9e91c3d3c1ca2a6ca51c77adb72f9876a	2026-12-22T11:54:15.806Z
fact_26aa3f66902549c0af5f7c46761c54ae	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0b741359d2261b818cd19553fe047df4fe0ed5f5	{"commit_sha":"0b741359d2261b818cd19553fe047df4fe0ed5f5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:37:17+08:00","subject":"feat(results): draw design flood thresholds on process chart","files_changed":["server-py/routers/design_flood.py","www/src/api/designFlood.js","www/src/components/results/ResultsManagement.vue","www/src/components/results/ResultsProcess.vue"],"branch":"master"}	2026-12-22T11:54:15.821Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0b741359d2261b818cd19553fe047df4fe0ed5f5	2026-12-22T11:54:15.821Z
fact_74b8f8b38b224f87a6afa861724c0fae	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	5539e0d4c02ab85e10c2e7c902de580279d1b675	{"commit_sha":"5539e0d4c02ab85e10c2e7c902de580279d1b675","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:29:41+08:00","subject":"docs: record design flood page actions","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:15.835Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:5539e0d4c02ab85e10c2e7c902de580279d1b675	2026-12-22T11:54:15.835Z
fact_dfa68411c5b349788fab40e3dbc93c3b	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d515a0f79f5f0952b6e1e07dee2415238329ef51	{"commit_sha":"d515a0f79f5f0952b6e1e07dee2415238329ef51","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:29:36+08:00","subject":"feat: design flood import and risk repair in data management UI","files_changed":["server-py/main.py","server-py/routers/design_flood.py","www/src/api/designFlood.js","www/src/components/data/DataManagement.vue","www/src/components/data/DesignFloodPanel.vue"],"branch":"master"}	2026-12-22T11:54:15.849Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d515a0f79f5f0952b6e1e07dee2415238329ef51	2026-12-22T11:54:15.849Z
fact_e1d28d21532a49ea8d98bf39071e6165	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0e51c9c02a18366b0e0a974e943a6b0ba4fb1d34	{"commit_sha":"0e51c9c02a18366b0e0a974e943a6b0ba4fb1d34","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:24:50+08:00","subject":"docs: record design flood risk repair","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:15.863Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0e51c9c02a18366b0e0a974e943a6b0ba4fb1d34	2026-12-22T11:54:15.863Z
fact_2fe34b9bdbf04142ac3b1bcb41e57382	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	45b4b2f38df9e91f2d3ce31280091f7ace8bc985	{"commit_sha":"45b4b2f38df9e91f2d3ce31280091f7ace8bc985","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:24:44+08:00","subject":"fix(risk): repair proto risk from existing scenario outputs","files_changed":["server-py/scripts/repair_risk_proto.py"],"branch":"master"}	2026-12-22T11:54:15.878Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:45b4b2f38df9e91f2d3ce31280091f7ace8bc985	2026-12-22T11:54:15.878Z
fact_6340946476484e9587a3718391cc77a0	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	7309d5ebb2d277ccc9239e452fb87fa99e28ceaa	{"commit_sha":"7309d5ebb2d277ccc9239e452fb87fa99e28ceaa","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:24:04+08:00","subject":"fix(risk): handle missing design flood frequency rows","files_changed":["server-py/routers/river_map.py"],"branch":"master"}	2026-12-22T11:54:15.892Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:7309d5ebb2d277ccc9239e452fb87fa99e28ceaa	2026-12-22T11:54:15.892Z
fact_726e0c177eb6497fbfb5fa0fb6e7b2ce	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d3bdd2553d7c3b883e9a981996c5cd23c2627f7f	{"commit_sha":"d3bdd2553d7c3b883e9a981996c5cd23c2627f7f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T11:11:53+08:00","subject":"fix(db): disable SQLite WAL on Docker bind mounts","files_changed":["server-py/db_provider/db.py"],"branch":"master"}	2026-12-22T11:54:15.907Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d3bdd2553d7c3b883e9a981996c5cd23c2627f7f	2026-12-22T11:54:15.907Z
fact_1d44d8d209d14dc6856cdf9f83f6e7e2	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	f1632e4fb2eaa3e1354720a809e7771aadcd0bed	{"commit_sha":"f1632e4fb2eaa3e1354720a809e7771aadcd0bed","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T08:51:48+08:00","subject":"docs: record HN43 design flood import","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:15.921Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:f1632e4fb2eaa3e1354720a809e7771aadcd0bed	2026-12-22T11:54:15.921Z
fact_bead130a2cf74d08bebed9e8018c8273	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d4681ea548fae021113f03d5d4e8bc222f75dae5	{"commit_sha":"d4681ea548fae021113f03d5d4e8bc222f75dae5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-14T08:51:44+08:00","subject":"feat(data): import HN43 unit design floods for risk stats","files_changed":["docs/design-flood-import-hn43.md","server-py/scripts/import_hn43_design_flood.py"],"branch":"master"}	2026-12-22T11:54:15.936Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d4681ea548fae021113f03d5d4e8bc222f75dae5	2026-12-22T11:54:15.936Z
fact_329f01b4c7994e75ba77a66dfedc313d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	168a66765a8448fa71da994fa05883b0bae63407	{"commit_sha":"168a66765a8448fa71da994fa05883b0bae63407","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T18:31:22+08:00","subject":"docs: record plan creation wizard","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:15.950Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:168a66765a8448fa71da994fa05883b0bae63407	2026-12-22T11:54:15.950Z
fact_31f85b0bc101482c9913251595b9a75d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	4e12981650e621edf1dc093cd60d2e7ca8d58ae3	{"commit_sha":"4e12981650e621edf1dc093cd60d2e7ca8d58ae3","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T18:31:17+08:00","subject":"feat(www): inline tabbed plan creation wizard","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:15.964Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:4e12981650e621edf1dc093cd60d2e7ca8d58ae3	2026-12-22T11:54:15.964Z
fact_37b7bb265ad54cd9bc50dde32b6aa47a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	a57959f24997b5bf20854b1c5b457a9e855abbb5	{"commit_sha":"a57959f24997b5bf20854b1c5b457a9e855abbb5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T18:06:12+08:00","subject":"fix(www): create engineering from selected units without preset scope","files_changed":["www/src/components/engineering/EngineeringManagement.vue"],"branch":"master"}	2026-12-22T11:54:15.977Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:a57959f24997b5bf20854b1c5b457a9e855abbb5	2026-12-22T11:54:15.977Z
fact_2ca52535b6994c658c3b3b5a9e0eb68d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	9ec4dbada8ce3099306bc437818738774a0db81f	{"commit_sha":"9ec4dbada8ce3099306bc437818738774a0db81f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T17:47:44+08:00","subject":"feat(www): show all units and lasso selection for new engineering","files_changed":["www/src/api/engineering.js","www/src/components/engineering/EngineeringManagement.vue","www/src/components/engineering/EngineeringMap.vue","www/src/components/engineering/engineering-management.css"],"branch":"master"}	2026-12-22T11:54:15.992Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:9ec4dbada8ce3099306bc437818738774a0db81f	2026-12-22T11:54:15.992Z
fact_f9dc3a73302c4459a0f9d8b85cfed4ae	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	da35d4b501b4498e51f63cf7459793a2617df212	{"commit_sha":"da35d4b501b4498e51f63cf7459793a2617df212","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T17:13:32+08:00","subject":"docs: record projects-v2 engineering map","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.006Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:da35d4b501b4498e51f63cf7459793a2617df212	2026-12-22T11:54:16.006Z
fact_18007003f20a46c0bb9cbb73a35cc0b6	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	e21ed27a8a18e8b79e7df95c9b0b519a33cab784	{"commit_sha":"e21ed27a8a18e8b79e7df95c9b0b519a33cab784","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T17:13:27+08:00","subject":"feat(www): real map and projects-v2 route for engineering page","files_changed":["www/src/App.vue","www/src/components/engineering/EngineeringManagement.vue","www/src/components/engineering/EngineeringMap.vue","www/src/components/engineering/engineering-management.css"],"branch":"master"}	2026-12-22T11:54:16.019Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:e21ed27a8a18e8b79e7df95c9b0b519a33cab784	2026-12-22T11:54:16.019Z
fact_aa469d21dce74832a0cb72c281427c7c	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0d481f0cb7345afedb5127400f78ba378ec0c7ef	{"commit_sha":"0d481f0cb7345afedb5127400f78ba378ec0c7ef","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T16:48:58+08:00","subject":"docs: record plan map control stations and river resobs","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.035Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0d481f0cb7345afedb5127400f78ba378ec0c7ef	2026-12-22T11:54:16.035Z
fact_d9cb934b32344870a26cbcc76bb0a743	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	e0ed617dd04b9330d50ca0203a4fe8de4e19abb4	{"commit_sha":"e0ed617dd04b9330d50ca0203a4fe8de4e19abb4","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T16:48:40+08:00","subject":"feat: map and control stations for reservoir plan management","files_changed":["docs/engineering-and-resobs.md","server-py/calc_unit/calc_unit_model.py","server-py/routers/plans_v2.py","server-py/routers/resobs.py","server-py/tests/test_resobs_api.py","www/src/api/planMap.js","www/src/api/planResobs.js","www/src/components/plans/PlanMap.vue","www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:16.049Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:e0ed617dd04b9330d50ca0203a4fe8de4e19abb4	2026-12-22T11:54:16.049Z
fact_94b313cbdee14c7c9f83d8012b3ef79e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0d19651c7e5dfb7899e4296bed50668d7899f1a5	{"commit_sha":"0d19651c7e5dfb7899e4296bed50668d7899f1a5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T16:05:02+08:00","subject":"fix(www): remove empty result prompt from map canvas","files_changed":["www/src/components/results/ResultsMap.vue"],"branch":"master"}	2026-12-22T11:54:16.064Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0d19651c7e5dfb7899e4296bed50668d7899f1a5	2026-12-22T11:54:16.064Z
fact_7d59f62b0b054944a3427ac82df5755e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d32ae513a9922b874b7bfa5a26e14fbf008cf94f	{"commit_sha":"d32ae513a9922b874b7bfa5a26e14fbf008cf94f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T16:02:47+08:00","subject":"fix(www): selecting result checkbox updates map and process","files_changed":["www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:16.080Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d32ae513a9922b874b7bfa5a26e14fbf008cf94f	2026-12-22T11:54:16.080Z
fact_bcdf5ea862ee4d51abd6ac33e0b03108	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	df8c7d24c38886524d4bc373460280a9e9090919	{"commit_sha":"df8c7d24c38886524d4bc373460280a9e9090919","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T15:53:57+08:00","subject":"feat(www): add clear time range action for result search","files_changed":["www/src/components/css/results-management.css","www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:16.095Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:df8c7d24c38886524d4bc373460280a9e9090919	2026-12-22T11:54:16.095Z
fact_9622d221aa3c476293668c0f561d61a6	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	761b4157c89d97a266f7886c191fa1cff7cb5717	{"commit_sha":"761b4157c89d97a266f7886c191fa1cff7cb5717","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T15:51:58+08:00","subject":"fix(www): clarify results map empty state under T0 filter","files_changed":["www/src/components/results/ResultsManagement.vue","www/src/components/results/ResultsMap.vue"],"branch":"master"}	2026-12-22T11:54:16.111Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:761b4157c89d97a266f7886c191fa1cff7cb5717	2026-12-22T11:54:16.111Z
fact_433bc3b27f1f4da6b5ca56a70c1fdd5b	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	7771820dd3e22750c7ed41ce2868383c8730530f	{"commit_sha":"7771820dd3e22750c7ed41ce2868383c8730530f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T15:31:47+08:00","subject":"feat(www): default results T0 filter to yesterday 08:00 window","files_changed":["www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:16.127Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:7771820dd3e22750c7ed41ce2868383c8730530f	2026-12-22T11:54:16.127Z
fact_3bbf787620f24f3d98cd148d4f02bed7	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	4e86b7c782bf2638a9c1eac7625522093af2b6b3	{"commit_sha":"4e86b7c782bf2638a9c1eac7625522093af2b6b3","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T15:05:37+08:00","subject":"docs: record results map and range statistics","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.142Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:4e86b7c782bf2638a9c1eac7625522093af2b6b3	2026-12-22T11:54:16.142Z
fact_f3eda4bb95ef44809e96243ac6e7c5c8	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	1d1882a2390111537435f7e3cd772fe52f5cf0c8	{"commit_sha":"1d1882a2390111537435f7e3cd772fe52f5cf0c8","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T15:05:32+08:00","subject":"feat(www): interactive unit map, range stats and project tree in results","files_changed":["www/src/api/resultMgmt.js","www/src/components/css/results-management.css","www/src/components/results/ResultsManagement.vue","www/src/components/results/ResultsMap.vue","www/src/components/results/ResultsProcess.vue","www/src/components/results/ResultsStats.vue","www/src/components/results/resultsShared.js"],"branch":"master"}	2026-12-22T11:54:16.157Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:1d1882a2390111537435f7e3cd772fe52f5cf0c8	2026-12-22T11:54:16.157Z
fact_d188b7341eaf47cfae24d17ae07ae2dd	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	81f40fc2779f1e9309822aa50898fc6d7f59c470	{"commit_sha":"81f40fc2779f1e9309822aa50898fc6d7f59c470","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T14:13:48+08:00","subject":"fix(www): ignore personal pseudo plans and clear failed selection","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:16.171Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:81f40fc2779f1e9309822aa50898fc6d7f59c470	2026-12-22T11:54:16.171Z
fact_1265746f3e2d49af93b4b3dccd7a85df	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	4929caab691af984ebea10eaeb11d8f81de866c5	{"commit_sha":"4929caab691af984ebea10eaeb11d8f81de866c5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T14:11:17+08:00","subject":"docs: record rebuilt page workspaces","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.185Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:4929caab691af984ebea10eaeb11d8f81de866c5	2026-12-22T11:54:16.185Z
fact_3eff9258496d412191cf51eef462da82	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	720ed5a88a718ab3be566a23f898da1c7796d448	{"commit_sha":"720ed5a88a718ab3be566a23f898da1c7796d448","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-10T14:11:10+08:00","subject":"feat(www): rebuild engineering, plans, results and simulation workspaces","files_changed":["www/src/api/engineering.js","www/src/api/resultMgmt.js","www/src/components/css/TopNav.css","www/src/components/css/calc-plan.css","www/src/components/css/results-management.css","www/src/components/engineering/EngineeringManagement.vue","www/src/components/engineering/engineering-management.css","www/src/components/map/TopNav.vue","www/src/components/plans/PlanV2Page.vue","www/src/components/results/ResultsManagement.vue","www/src/components/results/ResultsMap.vue","www/src/components/results/ResultsPlayer.vue","www/src/components/results/ResultsProcess.vue","www/src/components/results/ResultsStats.vue","www/src/components/results/resultsShared.js","www/src/components/simulation/CalcPlanList.vue"],"branch":"master"}	2026-12-22T11:54:16.199Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:720ed5a88a718ab3be566a23f898da1c7796d448	2026-12-22T11:54:16.199Z
fact_4117e1ab7332446a969dab52d67cd15a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	7fae6c7b7586045c363736ac94fc68b521456198	{"commit_sha":"7fae6c7b7586045c363736ac94fc68b521456198","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:52:09+08:00","subject":"docs: add engineering v2 acceptance checklist","files_changed":["docs/acceptance-engineering-v2.md"],"branch":"master"}	2026-12-22T11:54:16.213Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:7fae6c7b7586045c363736ac94fc68b521456198	2026-12-22T11:54:16.213Z
fact_82eb7bcf70e04587bb179400c0453416	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	b3a9671e3bfee7b8c48a7e9e6bd3839225d2ea9a	{"commit_sha":"b3a9671e3bfee7b8c48a7e9e6bd3839225d2ea9a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:51:10+08:00","subject":"docs: record automatic reservoir observed import","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.227Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:b3a9671e3bfee7b8c48a7e9e6bd3839225d2ea9a	2026-12-22T11:54:16.227Z
fact_0e2287a1ecf84746aea837f67d98df27	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	4aebac57b58872d2126f72ff4c32303b4d7cab75	{"commit_sha":"4aebac57b58872d2126f72ff4c32303b4d7cab75","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:50:53+08:00","subject":"feat(engine): auto import observed resObs for reservoir plans","files_changed":["server-py/core/executor_stvs_async.py","server-py/routers/resobs.py"],"branch":"master"}	2026-12-22T11:54:16.241Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:4aebac57b58872d2126f72ff4c32303b4d7cab75	2026-12-22T11:54:16.241Z
fact_4316f2fed8e842d2b6803c9025241c6d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	4104f9aac34ad7e2ee037a7e07961379c3cb2879	{"commit_sha":"4104f9aac34ad7e2ee037a7e07961379c3cb2879","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:50:10+08:00","subject":"docs: record plan observed flow import","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.261Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:4104f9aac34ad7e2ee037a7e07961379c3cb2879	2026-12-22T11:54:16.261Z
fact_d33d0334d631455a890a700ddc57277d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	9e070968fe53e7f73f27d198075754d32f1c2a0f	{"commit_sha":"9e070968fe53e7f73f27d198075754d32f1c2a0f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:50:00+08:00","subject":"feat(www): import observed resObs from plan reservoir editor","files_changed":["www/src/api/resobs.js","www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:16.276Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:9e070968fe53e7f73f27d198075754d32f1c2a0f	2026-12-22T11:54:16.276Z
fact_f063b1a5192f4ba59ccbe898e85fde30	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	66cdef4a211d560e1147e0f2fd300e844fe11581	{"commit_sha":"66cdef4a211d560e1147e0f2fd300e844fe11581","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:49:02+08:00","subject":"feat(resobs): import observed flow from nearest station","files_changed":["server-py/routers/resobs.py"],"branch":"master"}	2026-12-22T11:54:16.291Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:66cdef4a211d560e1147e0f2fd300e844fe11581	2026-12-22T11:54:16.291Z
fact_8155ad677d994281a2b4c06b1ac4c9fc	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	42c273193d72f4b90edb5f4f99b7512bd26aceb7	{"commit_sha":"42c273193d72f4b90edb5f4f99b7512bd26aceb7","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:48:23+08:00","subject":"docs: record resObs station import","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.307Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:42c273193d72f4b90edb5f4f99b7512bd26aceb7	2026-12-22T11:54:16.307Z
fact_d55331462b494a09873ec845f874a2ae	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	8471ea9b445fef74012052e325a4008b516e4049	{"commit_sha":"8471ea9b445fef74012052e325a4008b516e4049","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:47:49+08:00","subject":"feat(resobs): import observed flow from station into resObs","files_changed":["server-py/routers/resobs.py","server-py/tests/test_resobs_api.py"],"branch":"master"}	2026-12-22T11:54:16.321Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:8471ea9b445fef74012052e325a4008b516e4049	2026-12-22T11:54:16.321Z
fact_b2aabf5c885a4447b5cc6788d38ab75d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ee1b83815c28a2c3915734a7761300226d6c5b98	{"commit_sha":"ee1b83815c28a2c3915734a7761300226d6c5b98","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:46:13+08:00","subject":"docs: record reservoir flow source validation","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.336Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ee1b83815c28a2c3915734a7761300226d6c5b98	2026-12-22T11:54:16.336Z
fact_a53e5a60aec448228b4bd541218cbc06	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	df039c47b95be14aeb950117abddd98fc9f0aa7b	{"commit_sha":"df039c47b95be14aeb950117abddd98fc9f0aa7b","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:46:02+08:00","subject":"feat(engine): validate reservoir unit flow sources before run","files_changed":["server-py/core/executor_stvs.py","server-py/core/executor_stvs_async.py","server-py/tests/test_reservoir_sources.py"],"branch":"master"}	2026-12-22T11:54:16.351Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:df039c47b95be14aeb950117abddd98fc9f0aa7b	2026-12-22T11:54:16.351Z
fact_62240a80be3b44c1aaf214a6a0643b64	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	31ea1c0bc281a30eb7e8dbbf564080ad404a80b0	{"commit_sha":"31ea1c0bc281a30eb7e8dbbf564080ad404a80b0","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:42:51+08:00","subject":"docs: record result risk playback","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.365Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:31ea1c0bc281a30eb7e8dbbf564080ad404a80b0	2026-12-22T11:54:16.365Z
fact_719626b2d8c643169e1068fddfdc9f39	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	50eaa9ee35650682112601f1bd37c8c9e75416a8	{"commit_sha":"50eaa9ee35650682112601f1bd37c8c9e75416a8","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:42:44+08:00","subject":"feat(www): risk-level strip for result timeline","files_changed":["www/src/components/css/results-management.css","www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:16.379Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:50eaa9ee35650682112601f1bd37c8c9e75416a8	2026-12-22T11:54:16.379Z
fact_b4d0c129c73649c5b8ab58c812fb426b	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	a1cc8626e472e5607da3b97c9657de3b1a7b9409	{"commit_sha":"a1cc8626e472e5607da3b97c9657de3b1a7b9409","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:41:48+08:00","subject":"feat(www): show design-flood risk at result playhead","files_changed":["www/src/components/css/results-management.css","www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:16.393Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:a1cc8626e472e5607da3b97c9657de3b1a7b9409	2026-12-22T11:54:16.393Z
fact_dc276138091d45c0affcc5bbfdc0c70d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	e2bba601911793e3edf7a3d8f935dace8845fbf9	{"commit_sha":"e2bba601911793e3edf7a3d8f935dace8845fbf9","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:37:29+08:00","subject":"docs: record city engineering presets for both instances","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.407Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:e2bba601911793e3edf7a3d8f935dace8845fbf9	2026-12-22T11:54:16.407Z
fact_00db021ec6404f989dba3469291606f3	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	a204ecdfbc5244fa817ce20aad2488965c5b0a9b	{"commit_sha":"a204ecdfbc5244fa817ce20aad2488965c5b0a9b","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:33:08+08:00","subject":"fix(www): default reservoir unit flow source to observed","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:16.436Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:a204ecdfbc5244fa817ce20aad2488965c5b0a9b	2026-12-22T11:54:16.436Z
fact_ab89de3399a24677953d2e239158bf02	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d9bcb83f2d99673b692e5b9ef4d0fcd773295d1a	{"commit_sha":"d9bcb83f2d99673b692e5b9ef4d0fcd773295d1a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:32:38+08:00","subject":"style(www): rename calculation regions to engineering in UI","files_changed":["www/src/components/simulation/FullSimulation.vue","www/src/components/simulation/SimHeader.vue"],"branch":"master"}	2026-12-22T11:54:16.450Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d9bcb83f2d99673b692e5b9ef4d0fcd773295d1a	2026-12-22T11:54:16.450Z
fact_7c9bdb2d2cbc4eeea0396f201f666554	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	f18cf38e5cc25dfee183013ac362051130ae148a	{"commit_sha":"f18cf38e5cc25dfee183013ac362051130ae148a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:31:31+08:00","subject":"feat(www): reservoir per-unit inflow source configuration","files_changed":["www/src/components/plans/PlanV2Page.vue"],"branch":"master"}	2026-12-22T11:54:16.466Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:f18cf38e5cc25dfee183013ac362051130ae148a	2026-12-22T11:54:16.466Z
fact_cd9f3773ec0f4c21986bd8d971d8a242	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	85fc6b202c82dfec1fe46c77f6b1a5d411ece72a	{"commit_sha":"85fc6b202c82dfec1fe46c77f6b1a5d411ece72a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:27:46+08:00","subject":"docs: record engineering and management pages","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.481Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:85fc6b202c82dfec1fe46c77f6b1a5d411ece72a	2026-12-22T11:54:16.481Z
fact_3e054b96f6d74a78b5561e0a22ffb6cc	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	3a0c699d6e4966e857749ad58d73416819298173	{"commit_sha":"3a0c699d6e4966e857749ad58d73416819298173","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:27:19+08:00","subject":"feat(www): tree plans and run controls on simulation page","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/css/calc-plan.css","www/src/components/css/sim-header.css","www/src/components/simulation/CalcPlanList.vue","www/src/components/simulation/FullSimulation.vue","www/src/components/simulation/SimHeader.vue","www/src/components/simulation/planTreeAdapter.js"],"branch":"master"}	2026-12-22T11:54:16.500Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:3a0c699d6e4966e857749ad58d73416819298173	2026-12-22T11:54:16.500Z
fact_557021302c9a42a1b1001756c0080f42	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	9363d1b98120c1a7bf0616045f5da0ec759a9bde	{"commit_sha":"9363d1b98120c1a7bf0616045f5da0ec759a9bde","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:27:08+08:00","subject":"feat(www): engineering, plans and results management pages","files_changed":["www/src/App.vue","www/src/api/engineering.js","www/src/api/resultMgmt.js","www/src/components/css/results-management.css","www/src/components/engineering/EngineeringManagement.vue","www/src/components/engineering/engineering-management.css","www/src/components/map/TopNav.vue","www/src/components/plans/PlanV2Page.vue","www/src/components/results/ResultsManagement.vue"],"branch":"master"}	2026-12-22T11:54:16.517Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:9363d1b98120c1a7bf0616045f5da0ec759a9bde	2026-12-22T11:54:16.517Z
fact_b149721b3e754322a9afa8fc0837632e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	cc96d7f19807a3bc4b2fa4b0094e7df39c7025ed	{"commit_sha":"cc96d7f19807a3bc4b2fa4b0094e7df39c7025ed","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T21:27:03+08:00","subject":"feat(calc_unit): engineering model and resObs flow channels","files_changed":["docs/database-schema.md","docs/engineering-and-resobs.md","docs/params-csv-reference.md","server-py/calc_unit/calc_unit_model.py","server-py/calc_unit/data_csv_gen.py","server-py/calc_unit/field_policy.py","server-py/calc_unit/param_model.py","server-py/calc_unit/params_descriptions.json","server-py/calc_unit/tests/test_resobs.py","server-py/calc_unit/virtual_table.py","server-py/core/plans.py","server-py/db_provider/db_models_calc_plan.py","server-py/db_provider/db_models_engineering.py","server-py/main.py","server-py/routers/calc_plan.py","server-py/routers/engineering.py","server-py/routers/resobs.py","server-py/scripts/import_city_engineering.py","server-py/scripts/migrate_engineering.py","server-py/sql/migrations/20261209_engineering.sql","server-py/tests/test_engineering.py","server-py/tests/test_resobs_api.py"],"branch":"master"}	2026-12-22T11:54:16.532Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:cc96d7f19807a3bc4b2fa4b0094e7df39c7025ed	2026-12-22T11:54:16.532Z
fact_d1e88f5da1c04fca9a0de66da7a45c30	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	60ca5a19e7e35241fffa258b809676ac3b31d2e1	{"commit_sha":"60ca5a19e7e35241fffa258b809676ac3b31d2e1","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T20:48:10+08:00","subject":"chore(git): 忽略 export 导出产物","files_changed":[".gitignore"],"branch":"master"}	2026-12-22T11:54:16.547Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:60ca5a19e7e35241fffa258b809676ac3b31d2e1	2026-12-22T11:54:16.547Z
fact_7ca64ca663754698ba51d3f33d3586c0	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	401c2c16eb840c1c65e6e0cc9c9c4e352a728f0b	{"commit_sha":"401c2c16eb840c1c65e6e0cc9c9c4e352a728f0b","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T20:48:10+08:00","subject":"feat(ops): 新增 WATA 合并导出与按水库等级重绑 UNITNM 脚本","files_changed":["server-py/scripts/merge_wata_shp.py","server-py/scripts/rebind_unitnm_by_reservoir_grade.py"],"branch":"master"}	2026-12-22T11:54:16.563Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:401c2c16eb840c1c65e6e0cc9c9c4e352a728f0b	2026-12-22T11:54:16.563Z
fact_849646e9cbaf4b2899c357198041bff0	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	e0a6118fc182b10445b64911bd50a649608354db	{"commit_sha":"e0a6118fc182b10445b64911bd50a649608354db","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T17:30:43+08:00","subject":"fix: recover orphan result snapshots and normalize result time filter","files_changed":["server-py/routers/calc_results.py"],"branch":"master"}	2026-12-22T11:54:16.735Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:e0a6118fc182b10445b64911bd50a649608354db	2026-12-22T11:54:16.735Z
fact_ca173c5e75204cee938a13f5edc84807	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	7f2d23148f1d917fb0224dc7c7ef506c8703c02f	{"commit_sha":"7f2d23148f1d917fb0224dc7c7ef506c8703c02f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T20:48:10+08:00","subject":"feat(data-io): 数据管理新增全量 WATA 合并导出（mtime 缓存）","files_changed":["functions.yaml","server-py/routers/data_io.py","www/src/api/dataMgmt.js","www/src/components/css/import-export.css","www/src/components/data/ImportExport.vue"],"branch":"master"}	2026-12-22T11:54:16.578Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:7f2d23148f1d917fb0224dc7c7ef506c8703c02f	2026-12-22T11:54:16.578Z
fact_cc83ab8a1e9541e68d5abb30c24366d4	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	924128ce5177e86e4ba44395c52237dd76f5ee0f	{"commit_sha":"924128ce5177e86e4ba44395c52237dd76f5ee0f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-09T20:48:10+08:00","subject":"feat(docker): 支持 QEMU 交叉构建 aarch64 镜像并提供 arm64 编排","files_changed":["docker/Dockerfile.arm64","docker/Dockerfile.arm64.dockerignore","docker/README.md","docker/docker-compose.arm64.yml"],"branch":"master"}	2026-12-22T11:54:16.594Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:924128ce5177e86e4ba44395c52237dd76f5ee0f	2026-12-22T11:54:16.594Z
fact_3c1d9c5c97604189ad032433daa738fb	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	4254d1d381919d840e4bd34e54122e335a21ac9a	{"commit_sha":"4254d1d381919d840e4bd34e54122e335a21ac9a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T19:43:14+08:00","subject":"refactor(www): simplify result query and compare actions","files_changed":["www/src/components/simulation/CalcResultCompare.vue"],"branch":"master"}	2026-12-22T11:54:16.608Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:4254d1d381919d840e4bd34e54122e335a21ac9a	2026-12-22T11:54:16.608Z
fact_4608d25368e444c28a0bbc406b8b4081	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	a0cb07880095def52e7a7c3fb810080b1fdaf990	{"commit_sha":"a0cb07880095def52e7a7c3fb810080b1fdaf990","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T19:40:13+08:00","subject":"fix(www): leave result query filters unselected by default","files_changed":["www/src/components/simulation/CalcResultCompare.vue"],"branch":"master"}	2026-12-22T11:54:16.622Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:a0cb07880095def52e7a7c3fb810080b1fdaf990	2026-12-22T11:54:16.622Z
fact_da5f6a5e46de47a79837e5f4e6e2f29e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	f17361c72d18c45645d7404595412ea8970075ed	{"commit_sha":"f17361c72d18c45645d7404595412ea8970075ed","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T19:38:12+08:00","subject":"style(www): show result list in four columns","files_changed":["www/src/components/simulation/CalcResultCompare.vue"],"branch":"master"}	2026-12-22T11:54:16.636Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:f17361c72d18c45645d7404595412ea8970075ed	2026-12-22T11:54:16.636Z
fact_7f436908c3d64e4d81829934d7edd193	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	9c2a15841741852e9a3202111d68822c70613817	{"commit_sha":"9c2a15841741852e9a3202111d68822c70613817","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T18:53:12+08:00","subject":"feat(www): shift report time 24h and reload rainfall","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.650Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:9c2a15841741852e9a3202111d68822c70613817	2026-12-22T11:54:16.650Z
fact_c042372c32594c1c8a2baa0613822639	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	8f56b6986010fa832ca74149c783f69ba5a738f7	{"commit_sha":"8f56b6986010fa832ca74149c783f69ba5a738f7","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T17:51:55+08:00","subject":"fix(www): sync multi-plan progress from session stats","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.664Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:8f56b6986010fa832ca74149c783f69ba5a738f7	2026-12-22T11:54:16.664Z
fact_79c441e2de694b1b9187f9bd20def157	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	bf4d3b2344674a626be2f057e2d29aa20258271f	{"commit_sha":"bf4d3b2344674a626be2f057e2d29aa20258271f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T17:45:54+08:00","subject":"feat: quick save from run panel and name-only result edit","files_changed":["server-py/routers/calc_results.py","www/src/api/calcResults.js","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.678Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:bf4d3b2344674a626be2f057e2d29aa20258271f	2026-12-22T11:54:16.678Z
fact_2d02e112b2914330b0cf9c8207f83567	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	b1ed31fa6caba75786fbf7948fcc5fe312a396eb	{"commit_sha":"b1ed31fa6caba75786fbf7948fcc5fe312a396eb","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T17:40:53+08:00","subject":"style(www): use proper icons in result comparison list","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.692Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:b1ed31fa6caba75786fbf7948fcc5fe312a396eb	2026-12-22T11:54:16.692Z
fact_2b40467bf7b241639a159961f1a6311f	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	a08d6de354dd51c476dab4e8f1652bce7a49803d	{"commit_sha":"a08d6de354dd51c476dab4e8f1652bce7a49803d","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T17:39:26+08:00","subject":"style(www): enlarge and align map tool icons","files_changed":["www/src/components/css/FullSimulation.css"],"branch":"master"}	2026-12-22T11:54:16.706Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:a08d6de354dd51c476dab4e8f1652bce7a49803d	2026-12-22T11:54:16.706Z
fact_5213f8bffb2f4bafb1c2a38f57671333	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	28b7142dd1f42e02f89f5095a4cc305369121ee2	{"commit_sha":"28b7142dd1f42e02f89f5095a4cc305369121ee2","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T17:35:54+08:00","subject":"feat(www): align comparison timeline and refine result list","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/shared/RiverHydroModal.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.721Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:28b7142dd1f42e02f89f5095a4cc305369121ee2	2026-12-22T11:54:16.721Z
fact_ec35beaf25c9427fb6bba0492f2d8924	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d964caabd7a4d64b76bc26005344b9a72139b6c7	{"commit_sha":"d964caabd7a4d64b76bc26005344b9a72139b6c7","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T17:23:41+08:00","subject":"feat(www): result comparison list drives map river comparison","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/simulation/CalcResultCompare.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.750Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d964caabd7a4d64b76bc26005344b9a72139b6c7	2026-12-22T11:54:16.750Z
fact_4d114439287c410ab57313fb2f4f2b3a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	138308cb8b15db2554905dbc6a972df840bd2cca	{"commit_sha":"138308cb8b15db2554905dbc6a972df840bd2cca","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T17:16:04+08:00","subject":"feat(www): filter calculation plans by name or code","files_changed":["www/src/components/simulation/CalcPlanList.vue"],"branch":"master"}	2026-12-22T11:54:16.764Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:138308cb8b15db2554905dbc6a972df840bd2cca	2026-12-22T11:54:16.764Z
fact_149fa9616d244f6db617588745d980d2	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ff705df14d1c7acda13d5f26d6fc8ec396698e02	{"commit_sha":"ff705df14d1c7acda13d5f26d6fc8ec396698e02","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T14:29:28+08:00","subject":"fix: unit names always read from CALC_UNIT_B","files_changed":["server-py/routers/layers.py","www/src/App.vue","www/src/components/map/CalcUnitPanel.vue","www/src/components/map/MapView.vue"],"branch":"master"}	2026-12-22T11:54:16.779Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ff705df14d1c7acda13d5f26d6fc8ec396698e02	2026-12-22T11:54:16.779Z
fact_bcba810f3ab94b6f91155c47b7f099ca	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	59ca1853f42c4a7c125408a4479c7a686abd8d3b	{"commit_sha":"59ca1853f42c4a7c125408a4479c7a686abd8d3b","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T14:27:25+08:00","subject":"refactor: resolve region queries from calculation scopes","files_changed":["server-py/routers/simu_data/unified.py","www/src/api/calcRegion.js"],"branch":"master"}	2026-12-22T11:54:16.793Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:59ca1853f42c4a7c125408a4479c7a686abd8d3b	2026-12-22T11:54:16.793Z
fact_c45df90d5687409f91b04dadca12f0d9	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	e2230fe13a3330bda406a101af3c02a2846d45de	{"commit_sha":"e2230fe13a3330bda406a101af3c02a2846d45de","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T14:26:37+08:00","subject":"refactor: drop all legacy calc region schema","files_changed":["server-py/sql/mysql_ddl.sql"],"branch":"master"}	2026-12-22T11:54:16.807Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:e2230fe13a3330bda406a101af3c02a2846d45de	2026-12-22T11:54:16.807Z
fact_1affe28822d846c2871d4553492515e8	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	1d69fe661beae99638767c31d47373b0f7e3c4e2	{"commit_sha":"1d69fe661beae99638767c31d47373b0f7e3c4e2","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T14:24:32+08:00","subject":"refactor: remove legacy calc region table","files_changed":["docs/database-schema.md","server-py/main.py","server-py/sql/sqlite_ddl.sql"],"branch":"master"}	2026-12-22T11:54:16.822Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:1d69fe661beae99638767c31d47373b0f7e3c4e2	2026-12-22T11:54:16.822Z
fact_f72403df5f624511a0220cf73c79cd8e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	bb5f18864fa8c9482cd43df54558c2c652b2f370	{"commit_sha":"bb5f18864fa8c9482cd43df54558c2c652b2f370","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T14:15:41+08:00","subject":"docs: record scope unification","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.836Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:bb5f18864fa8c9482cd43df54558c2c652b2f370	2026-12-22T11:54:16.836Z
fact_6ba7a689ad6141a9b0cceb4b29154c94	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0f388d7550c1e46f9a2467a83413ed74f4dbfd4b	{"commit_sha":"0f388d7550c1e46f9a2467a83413ed74f4dbfd4b","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T14:15:26+08:00","subject":"docs: unify calculation scopes, deprecate regions","files_changed":["docs/database-schema.md"],"branch":"master"}	2026-12-22T11:54:16.849Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0f388d7550c1e46f9a2467a83413ed74f4dbfd4b	2026-12-22T11:54:16.849Z
fact_4b10ae451bf34097b61733c61fbe4418	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	8129d9ec0645863d1b8c74ea156469220f67f0bc	{"commit_sha":"8129d9ec0645863d1b8c74ea156469220f67f0bc","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T14:06:45+08:00","subject":"feat: export plan package from data management","files_changed":["server-py/routers/data_io.py","www/src/api/dataMgmt.js","www/src/components/data/ImportExport.vue"],"branch":"master"}	2026-12-22T11:54:16.863Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:8129d9ec0645863d1b8c74ea156469220f67f0bc	2026-12-22T11:54:16.863Z
fact_69a330ca479545c19ce67ee2ef2c5ce5	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	34aef1e6a4062d42e3861fac6ce73ed28bae37f8	{"commit_sha":"34aef1e6a4062d42e3861fac6ce73ed28bae37f8","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:55:56+08:00","subject":"docs: record SQLite extension tables","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:16.877Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:34aef1e6a4062d42e3861fac6ce73ed28bae37f8	2026-12-22T11:54:16.877Z
fact_04dc3118ccde4f75805392998db4b5f1	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	6fb6c9967c653540ca28e5b24af5e7b0b88a7af1	{"commit_sha":"6fb6c9967c653540ca28e5b24af5e7b0b88a7af1","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:55:46+08:00","subject":"docs: document SQLite design storm and result tables","files_changed":["docs/database-schema.md","server-py/routers/simu_data/common.py"],"branch":"master"}	2026-12-22T11:54:16.892Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:6fb6c9967c653540ca28e5b24af5e7b0b88a7af1	2026-12-22T11:54:16.892Z
fact_0828730e0a8a4b35b308fa6dead0ba37	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	e087bf10860770815abcb69ce7c9ac404366b7cc	{"commit_sha":"e087bf10860770815abcb69ce7c9ac404366b7cc","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:49:02+08:00","subject":"feat(www): verify plan source after save","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.905Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:e087bf10860770815abcb69ce7c9ac404366b7cc	2026-12-22T11:54:16.905Z
fact_4ecf9d1044db4ff899a674c7bbba45ab	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ba1628af4872b60550128fe05cd12ddf200f2d1a	{"commit_sha":"ba1628af4872b60550128fe05cd12ddf200f2d1a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:44:08+08:00","subject":"fix(www): compare selected river rvcd before fallback","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.919Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ba1628af4872b60550128fe05cd12ddf200f2d1a	2026-12-22T11:54:16.919Z
fact_7992344d4cdb4acb99b6e878a3843fcc	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	34ce1c29345d0eb618ee60447108fd57b7d38717	{"commit_sha":"34ce1c29345d0eb618ee60447108fd57b7d38717","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:39:13+08:00","subject":"feat(www): overwrite existing snapshot by saved suffix","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.938Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:34ce1c29345d0eb618ee60447108fd57b7d38717	2026-12-22T11:54:16.938Z
fact_966193795e6a4bbd90216144c16951fd	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d598f607934d07661c06c68f38402589a4334b63	{"commit_sha":"d598f607934d07661c06c68f38402589a4334b63","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:38:55+08:00","subject":"feat: plan-first result query and overwrite save","files_changed":["server-py/routers/calc_results.py","www/src/api/calcResults.js","www/src/components/simulation/CalcResultCompare.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.953Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d598f607934d07661c06c68f38402589a4334b63	2026-12-22T11:54:16.953Z
fact_cb4d22a419e84959ba0f55f7d4d33c19	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	b5471d24035bf3cede9aef9f3a56ba5fef05f3fc	{"commit_sha":"b5471d24035bf3cede9aef9f3a56ba5fef05f3fc","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:35:26+08:00","subject":"fix: derive temp report time from data date_start","files_changed":["server-py/routers/calc_results.py"],"branch":"master"}	2026-12-22T11:54:16.969Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:b5471d24035bf3cede9aef9f3a56ba5fef05f3fc	2026-12-22T11:54:16.969Z
fact_7a1d640802594a0db8f8ef69c9baa5d5	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	77135d0971e2ab1aac5c9d8e90371b0509beb9c7	{"commit_sha":"77135d0971e2ab1aac5c9d8e90371b0509beb9c7","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:32:50+08:00","subject":"feat: record and use temp result report time","files_changed":["server-py/routers/calc_results.py","server-py/routers/simu_data/common.py","www/src/api/calcResults.js","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:16.985Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:77135d0971e2ab1aac5c9d8e90371b0509beb9c7	2026-12-22T11:54:16.985Z
fact_1f27bddede8a481fa9031e2bf20169b8	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	f7029690c6262f166668cd5a499060abdc91ac89	{"commit_sha":"f7029690c6262f166668cd5a499060abdc91ac89","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:26:06+08:00","subject":"fix(www): default result suffix from report time","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.001Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:f7029690c6262f166668cd5a499060abdc91ac89	2026-12-22T11:54:17.001Z
fact_5785fb24942c412584ca3b703614b866	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	461e432f6d1d1a9b85dfeb8ea5c601a3b15b3b37	{"commit_sha":"461e432f6d1d1a9b85dfeb8ea5c601a3b15b3b37","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:20:12+08:00","subject":"fix(www): show hydrology times at hour precision","files_changed":["www/src/components/shared/RiverHydroModal.vue","www/src/components/simulation/CalcResultCompare.vue"],"branch":"master"}	2026-12-22T11:54:17.014Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:461e432f6d1d1a9b85dfeb8ea5c601a3b15b3b37	2026-12-22T11:54:17.014Z
fact_02709ff54b60492d9d2f583ff562afa4	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	3e141c1a58659c3687b5780c207e2c232f49df0e	{"commit_sha":"3e141c1a58659c3687b5780c207e2c232f49df0e","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:18:24+08:00","subject":"fix(www): hide hand-drawn panel for design storm","files_changed":["www/src/components/simulation/CalcPlanEditor.vue"],"branch":"master"}	2026-12-22T11:54:17.029Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:3e141c1a58659c3687b5780c207e2c232f49df0e	2026-12-22T11:54:17.029Z
fact_5f96a33f4935400fb07eac70b85ad3ca	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	0ffd0215c6c98d5debf6ca03e3cd05c8de5c76a3	{"commit_sha":"0ffd0215c6c98d5debf6ca03e3cd05c8de5c76a3","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:14:55+08:00","subject":"fix(www): compare plan outputs after refresh","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.043Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:0ffd0215c6c98d5debf6ca03e3cd05c8de5c76a3	2026-12-22T11:54:17.043Z
fact_9fce46462e754374aaa1b14725794ae2	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ef7ea5f4cf0e84b10b102610c35025bd55ce0dcd	{"commit_sha":"ef7ea5f4cf0e84b10b102610c35025bd55ce0dcd","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:13:28+08:00","subject":"fix(www): keep save enabled after refresh","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.058Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ef7ea5f4cf0e84b10b102610c35025bd55ce0dcd	2026-12-22T11:54:17.058Z
fact_4e10b5397e5e4d919103c2d3520cd9db	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	de6c1d630081f0118f7af70b48000ee5e96d23e2	{"commit_sha":"de6c1d630081f0118f7af70b48000ee5e96d23e2","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:12:32+08:00","subject":"feat(www): compare selected plans on one river chart","files_changed":["www/src/components/shared/RiverHydroModal.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.071Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:de6c1d630081f0118f7af70b48000ee5e96d23e2	2026-12-22T11:54:17.071Z
fact_551f94978b5e4e10816662e9fc4d9185	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	3cb7430629c3aa0eaa43d75da911ff5ef2648597	{"commit_sha":"3cb7430629c3aa0eaa43d75da911ff5ef2648597","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T13:07:36+08:00","subject":"feat: same-period plan comparison and persistent save state","files_changed":["server-py/routers/calc_results.py","www/src/components/simulation/CalcResultCompare.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.087Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:3cb7430629c3aa0eaa43d75da911ff5ef2648597	2026-12-22T11:54:17.087Z
fact_76edf2bc8b984584abc354f941a992a4	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	48794e6a3d0e00d1942386c5681b5f832c00601a	{"commit_sha":"48794e6a3d0e00d1942386c5681b5f832c00601a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T12:44:04+08:00","subject":"feat(www): mark report time on river hydro chart","files_changed":["www/src/components/shared/RiverHydroModal.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.101Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:48794e6a3d0e00d1942386c5681b5f832c00601a	2026-12-22T11:54:17.101Z
fact_4c88cd2860ca4965a653df4d7bfa1096	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	496c7ea604bd5ebc34732d7dfe78ab24d1a9ceb1	{"commit_sha":"496c7ea604bd5ebc34732d7dfe78ab24d1a9ceb1","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T12:16:09+08:00","subject":"fix: query single unit without resolving project units","files_changed":["server-py/routers/simu_data/unified.py"],"branch":"master"}	2026-12-22T11:54:17.114Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:496c7ea604bd5ebc34732d7dfe78ab24d1a9ceb1	2026-12-22T11:54:17.114Z
fact_e98113137a244d86b01104e5ef224a92	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d6adcff44765282fac2c4dc2ea6e287f1cd81ee1	{"commit_sha":"d6adcff44765282fac2c4dc2ea6e287f1cd81ee1","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T12:14:31+08:00","subject":"fix: refresh plan before edit and preserve actual outside design storm","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.128Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d6adcff44765282fac2c4dc2ea6e287f1cd81ee1	2026-12-22T11:54:17.128Z
fact_1b07efa0ca7e422bb7f58611858cd863	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	9d97b9fab4c2aadb3401eeaf3bbb5382dfdb4527	{"commit_sha":"9d97b9fab4c2aadb3401eeaf3bbb5382dfdb4527","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T12:12:38+08:00","subject":"fix: keep actual rainfall outside design storm coverage","files_changed":["server-py/routers/simu_data/common.py"],"branch":"master"}	2026-12-22T11:54:17.143Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:9d97b9fab4c2aadb3401eeaf3bbb5382dfdb4527	2026-12-22T11:54:17.143Z
fact_be83e6387037428b9f6736d88c05bedf	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	304a0f019925a6ee5ce59cb8dbe0cf2df74bd6b6	{"commit_sha":"304a0f019925a6ee5ce59cb8dbe0cf2df74bd6b6","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T12:03:36+08:00","subject":"fix: apply assigned areal rain to every gauge","files_changed":["server-py/routers/simu_data/common.py"],"branch":"master"}	2026-12-22T11:54:17.156Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:304a0f019925a6ee5ce59cb8dbe0cf2df74bd6b6	2026-12-22T11:54:17.156Z
fact_cab64faa39f2407aa5ead3507208c22e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	76e6e53e31e39fa2072af4a059ee6996d05a9f3a	{"commit_sha":"76e6e53e31e39fa2072af4a059ee6996d05a9f3a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T12:01:44+08:00","subject":"fix: write design storm as unit areal series per gauge","files_changed":["server-py/routers/simu_data/common.py"],"branch":"master"}	2026-12-22T11:54:17.172Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:76e6e53e31e39fa2072af4a059ee6996d05a9f3a	2026-12-22T11:54:17.172Z
fact_d1d52393d8444916a242d1f8a5fc3d1a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	92e1cd318420e34bf36fd651fdfc055787aeb3ff	{"commit_sha":"92e1cd318420e34bf36fd651fdfc055787aeb3ff","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T11:57:33+08:00","subject":"fix(calc_unit): namespace plan results by plan code","files_changed":["server-py/calc_unit/constants.py","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.187Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:92e1cd318420e34bf36fd651fdfc055787aeb3ff	2026-12-22T11:54:17.187Z
fact_af594e822dde4e438394455585d575aa	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	277a49805b874e3e796805d470b319c7ec88cd09	{"commit_sha":"277a49805b874e3e796805d470b319c7ec88cd09","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T11:54:41+08:00","subject":"fix: distribute design storm by unique rain gauge","files_changed":["server-py/routers/simu_data/common.py"],"branch":"master"}	2026-12-22T11:54:17.202Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:277a49805b874e3e796805d470b319c7ec88cd09	2026-12-22T11:54:17.202Z
fact_bc17aca3eed040188566874bf9ab3278	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	21bd663f509e29df34496e02ec604c45d2eed71a	{"commit_sha":"21bd663f509e29df34496e02ec604c45d2eed71a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T11:44:32+08:00","subject":"style(www): merge run and status into one actions block","files_changed":["www/src/components/simulation/SimHeader.vue"],"branch":"master"}	2026-12-22T11:54:17.217Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:21bd663f509e29df34496e02ec604c45d2eed71a	2026-12-22T11:54:17.217Z
fact_e1a4f7b4544a4816a4bfc92ed91450e1	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	9103a32e057c96ad8ce8aa51c06292cf37911d83	{"commit_sha":"9103a32e057c96ad8ce8aa51c06292cf37911d83","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T11:42:09+08:00","subject":"docs: record design storm executor","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.232Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:9103a32e057c96ad8ce8aa51c06292cf37911d83	2026-12-22T11:54:17.232Z
fact_03d6312b1fca4403a34976eadab471ed	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	43fb219fb185086164942a2169ca4a7f4f837805	{"commit_sha":"43fb219fb185086164942a2169ca4a7f4f837805","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:03:11+08:00","subject":"style(www): align map tool icons with layer panel","files_changed":["www/src/components/css/FullSimulation.css"],"branch":"master"}	2026-12-22T11:54:17.419Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:43fb219fb185086164942a2169ca4a7f4f837805	2026-12-22T11:54:17.419Z
fact_ddd38c5277e642fe8d9fd447396d673f	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	54cc8933fc7f543fe7ad156849cbb367263603d0	{"commit_sha":"54cc8933fc7f543fe7ad156849cbb367263603d0","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T11:42:04+08:00","subject":"feat: apply WATA design storm with return period","files_changed":["server-py/routers/simu_data/common.py","www/src/components/simulation/CalcPlanEditor.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.247Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:54cc8933fc7f543fe7ad156849cbb367263603d0	2026-12-22T11:54:17.247Z
fact_49774f3bc4734ed6bc568c586532b4a9	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	57ce3cbcf7d61a7aa218e0fac74132a011478948	{"commit_sha":"57ce3cbcf7d61a7aa218e0fac74132a011478948","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T11:34:49+08:00","subject":"docs: record design storm zones","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.262Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:57ce3cbcf7d61a7aa218e0fac74132a011478948	2026-12-22T11:54:17.262Z
fact_278c477c44f540baa1caa1c48167a778	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	022eb3ce744ac6d108fe6bdbaf42587dd4cd85e4	{"commit_sha":"022eb3ce744ac6d108fe6bdbaf42587dd4cd85e4","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T11:07:35+08:00","subject":"docs: record WATA design storm table","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.290Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:022eb3ce744ac6d108fe6bdbaf42587dd4cd85e4	2026-12-22T11:54:17.290Z
fact_0ce15cce395140a0b6c526666131af83	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	8ced1ae9c3a1e968dade09df4a8011ef501c4a68	{"commit_sha":"8ced1ae9c3a1e968dade09df4a8011ef501c4a68","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:55:46+08:00","subject":"docs: record design storm table","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.305Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:8ced1ae9c3a1e968dade09df4a8011ef501c4a68	2026-12-22T11:54:17.305Z
fact_0eae5f58df1f48a58656db0019953502	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	18def2ffc933ca90cda89798cfd3b1c850d19d1c	{"commit_sha":"18def2ffc933ca90cda89798cfd3b1c850d19d1c","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:36:16+08:00","subject":"feat: include unsaved current result in result query","files_changed":["server-py/routers/calc_results.py","www/src/api/calcResults.js","www/src/components/simulation/CalcResultCompare.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.320Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:18def2ffc933ca90cda89798cfd3b1c850d19d1c	2026-12-22T11:54:17.320Z
fact_8cf86873b4f540faaa002021e8bc468a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	78b46c9da42d5559af1bd88e3952c3245069cf65	{"commit_sha":"78b46c9da42d5559af1bd88e3952c3245069cf65","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:27:43+08:00","subject":"style(www): unify run and status header groups","files_changed":["www/src/components/css/sim-header.css"],"branch":"master"}	2026-12-22T11:54:17.333Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:78b46c9da42d5559af1bd88e3952c3245069cf65	2026-12-22T11:54:17.333Z
fact_021999467fc24ce584ae641e736397e1	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	6ef8c5834861155ad2280776b990e4d6fef3951c	{"commit_sha":"6ef8c5834861155ad2280776b990e4d6fef3951c","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:26:20+08:00","subject":"docs: record result query","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.348Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:6ef8c5834861155ad2280776b990e4d6fef3951c	2026-12-22T11:54:17.348Z
fact_34f0962df9d74845bfadf112443e148a	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d0c610e735e17e882ce79f3eec6384fe184cf76e	{"commit_sha":"d0c610e735e17e882ce79f3eec6384fe184cf76e","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:26:10+08:00","subject":"feat: add saved result query and comparison","files_changed":["server-py/routers/calc_results.py","www/src/api/calcResults.js","www/src/components/simulation/CalcResultCompare.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.362Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d0c610e735e17e882ce79f3eec6384fe184cf76e	2026-12-22T11:54:17.362Z
fact_a5dd4c9d45e442baa80efd6925a19b93	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ac213479f6e3d4dd9bc1fb417836f1f13cd208a4	{"commit_sha":"ac213479f6e3d4dd9bc1fb417836f1f13cd208a4","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:22:00+08:00","subject":"docs: record calculation result snapshots","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.375Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ac213479f6e3d4dd9bc1fb417836f1f13cd208a4	2026-12-22T11:54:17.375Z
fact_75d687f60bea4d049f13a79804eb9c08	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	055acfc0dd4bf6ecdecd85c7feaebeac99e493c2	{"commit_sha":"055acfc0dd4bf6ecdecd85c7feaebeac99e493c2","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:21:55+08:00","subject":"feat: add manual calculation result snapshots","files_changed":["server-py/main.py","server-py/routers/calc_results.py","www/src/api/calcResults.js","www/src/components/css/FullSimulation.css","www/src/components/shared/ForecastResultModal.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.389Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:055acfc0dd4bf6ecdecd85c7feaebeac99e493c2	2026-12-22T11:54:17.389Z
fact_68bfc7c022ab4311ba8490ef2ca4152d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d5b8d5646ccb68b46e3c9bbc8ebdb41a6bda529b	{"commit_sha":"d5b8d5646ccb68b46e3c9bbc8ebdb41a6bda529b","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T10:05:52+08:00","subject":"style(www): remove redundant header groups","files_changed":["www/src/components/css/sim-header.css","www/src/components/simulation/SimHeader.vue"],"branch":"master"}	2026-12-22T11:54:17.404Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d5b8d5646ccb68b46e3c9bbc8ebdb41a6bda529b	2026-12-22T11:54:17.404Z
fact_3a86555d6c08431bb46f219619a4428b	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	2637e4afd5230559227b4b24fd83b42c1754c597	{"commit_sha":"2637e4afd5230559227b4b24fd83b42c1754c597","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T09:55:23+08:00","subject":"feat(www): move upstream/downstream/forecast to map icon toolbar","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/simulation/FullSimulation.vue","www/src/components/simulation/SimHeader.vue"],"branch":"master"}	2026-12-22T11:54:17.448Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:2637e4afd5230559227b4b24fd83b42c1754c597	2026-12-22T11:54:17.448Z
fact_f2532fcde08b4d2cba93cb8eebae4337	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	01b7f5a0e3126d8ab0d98343e990caed645d12d9	{"commit_sha":"01b7f5a0e3126d8ab0d98343e990caed645d12d9","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-08T09:43:34+08:00","subject":"fix(www): close region draft after successful save","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.465Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:01b7f5a0e3126d8ab0d98343e990caed645d12d9	2026-12-22T11:54:17.465Z
fact_66773cef12244474be0dd25f219c8b7f	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	f41653fca94ccb2d86f813bc5d32fa9f598e947d	{"commit_sha":"f41653fca94ccb2d86f813bc5d32fa9f598e947d","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T21:08:51+08:00","subject":"docs: record Hunan water image registration","files_changed":["docs/map-layers.md","functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.479Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:f41653fca94ccb2d86f813bc5d32fa9f598e947d	2026-12-22T11:54:17.479Z
fact_d80f059ad6564ec49c79fea988608555	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	963a0600de6f479487fe619d39cc92fa75c6395a	{"commit_sha":"963a0600de6f479487fe619d39cc92fa75c6395a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T21:08:44+08:00","subject":"feat: add georeferenced Hunan water system image layer","files_changed":["www/public/data/hunan_water_system.jpg","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.494Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:963a0600de6f479487fe619d39cc92fa75c6395a	2026-12-22T11:54:17.494Z
fact_59f5dbede5964842b8c32bf0510eb1f0	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	489cb27b462d903c959c43a498f06bbb30f1317a	{"commit_sha":"489cb27b462d903c959c43a498f06bbb30f1317a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T20:49:15+08:00","subject":"perf: expand region upstream in one DB connection","files_changed":["server-py/routers/calc_region.py"],"branch":"master"}	2026-12-22T11:54:17.507Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:489cb27b462d903c959c43a498f06bbb30f1317a	2026-12-22T11:54:17.507Z
fact_603443a27fe4439588a11bc6716d856e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	ec87e30af4b67aa15dc7e37796a1d54751a1958d	{"commit_sha":"ec87e30af4b67aa15dc7e37796a1d54751a1958d","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:22:27+08:00","subject":"docs: record basemap xyz config","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.522Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:ec87e30af4b67aa15dc7e37796a1d54751a1958d	2026-12-22T11:54:17.522Z
fact_f9c1ad035ee94b92bfeae7532ca1ac2d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	35e351126a3a4f28adcc6ca9c79d6fc92795059b	{"commit_sha":"35e351126a3a4f28adcc6ca9c79d6fc92795059b","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:22:23+08:00","subject":"feat: store basemap xyz kind and tile url","files_changed":["docs/map-layers.md","server-py/routers/map_layers.py"],"branch":"master"}	2026-12-22T11:54:17.535Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:35e351126a3a4f28adcc6ca9c79d6fc92795059b	2026-12-22T11:54:17.535Z
fact_bde1ce600b4044a6a8226e59e87f6c14	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	5c93c4d02e240dd2e5c1a5c30093829736ae4c5a	{"commit_sha":"5c93c4d02e240dd2e5c1a5c30093829736ae4c5a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:21:07+08:00","subject":"docs: record split reservoir layers","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.550Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:5c93c4d02e240dd2e5c1a5c30093829736ae4c5a	2026-12-22T11:54:17.550Z
fact_5aa9475936f14f3d9c82b8bda02f325e	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	8806e62cea0ede9fb64b7c7d003feb43b5a243a1	{"commit_sha":"8806e62cea0ede9fb64b7c7d003feb43b5a243a1","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:21:02+08:00","subject":"feat: split reservoir layers and add page/zoom layer config","files_changed":["docs/map-layers.md","server-py/routers/map_layers.py","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.564Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:8806e62cea0ede9fb64b7c7d003feb43b5a243a1	2026-12-22T11:54:17.564Z
fact_895860082160482993a57aaafc4802c5	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	123b371c3b398e39ee5be09d3f161fb0d505c1fd	{"commit_sha":"123b371c3b398e39ee5be09d3f161fb0d505c1fd","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:16:41+08:00","subject":"docs: record reservoir level classification","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.579Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:123b371c3b398e39ee5be09d3f161fb0d505c1fd	2026-12-22T11:54:17.579Z
fact_a21bb7b47e414dd7bbf8d7a83686a113	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	9fd2e9dc51c52cd24d666a4338733218a88484c5	{"commit_sha":"9fd2e9dc51c52cd24d666a4338733218a88484c5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:16:35+08:00","subject":"feat: classify reservoirs as large/medium/small","files_changed":["server-py/layers/registry.py","www/src/components/css/FullSimulation.css","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.594Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:9fd2e9dc51c52cd24d666a4338733218a88484c5	2026-12-22T11:54:17.594Z
fact_c63774f59ecc45b6875e80b22afdbb41	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	848e7b81b33ebf2d9a4d32a2dcc6c75907c93ce5	{"commit_sha":"848e7b81b33ebf2d9a4d32a2dcc6c75907c93ce5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:14:33+08:00","subject":"docs: record map layer and reservoir naming feature","files_changed":["functions.yaml"],"branch":"master"}	2026-12-22T11:54:17.608Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:848e7b81b33ebf2d9a4d32a2dcc6c75907c93ce5	2026-12-22T11:54:17.608Z
fact_7c8306c9ee3546ceb88e02aa412ec3ff	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	22e5ef254face4de87194f62afc0eefb9fb51019	{"commit_sha":"22e5ef254face4de87194f62afc0eefb9fb51019","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:14:27+08:00","subject":"feat: reservoir-based unit names and DB-driven map layers","files_changed":["docs/map-layers.md","server-py/layers/registry.py","server-py/main.py","server-py/routers/map_layers.py","www/src/api/mapLayers.js","www/src/components/css/FullSimulation.css","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.623Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:22e5ef254face4de87194f62afc0eefb9fb51019	2026-12-22T11:54:17.623Z
fact_eda4f3d7778649a7b2ec9f3b7cf61889	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	dd5a9a09d453510d9e8f031c30e9048ddff04a6e	{"commit_sha":"dd5a9a09d453510d9e8f031c30e9048ddff04a6e","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:05:47+08:00","subject":"fix(www): clear unit search after selection","files_changed":["www/src/components/simulation/UnitSearchBox.vue"],"branch":"master"}	2026-12-22T11:54:17.638Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:dd5a9a09d453510d9e8f031c30e9048ddff04a6e	2026-12-22T11:54:17.638Z
fact_977c64c893544b7ca35b4f467953a752	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	cd11f61668032736b768ef1fbdec6ff6653891d1	{"commit_sha":"cd11f61668032736b768ef1fbdec6ff6653891d1","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:05:37+08:00","subject":"fix(www): place selected unit label below search box","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.653Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:cd11f61668032736b768ef1fbdec6ff6653891d1	2026-12-22T11:54:17.653Z
fact_1b1f7ea9b9124a1e9416068878b5f285	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	050ab5be7f7655d6c441d40b8064e43c08c03511	{"commit_sha":"050ab5be7f7655d6c441d40b8064e43c08c03511","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:04:15+08:00","subject":"feat(www): show selected unit name and code on map","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.668Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:050ab5be7f7655d6c441d40b8064e43c08c03511	2026-12-22T11:54:17.668Z
fact_d33b3c5daa1b4168ab38ed0de0b36aaf	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	67cbfdd1b76c74df854439ba86783b18d9dd6e47	{"commit_sha":"67cbfdd1b76c74df854439ba86783b18d9dd6e47","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:02:52+08:00","subject":"fix(www): apply rain totals only after hand drawing ends","files_changed":["www/src/components/models/RainDraw.vue"],"branch":"master"}	2026-12-22T11:54:17.683Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:67cbfdd1b76c74df854439ba86783b18d9dd6e47	2026-12-22T11:54:17.683Z
fact_70a4d9d57d0c4d0b8b06d1ad490eda5d	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	169e77e84477f93fedd0c8a5454ee147cdde2193	{"commit_sha":"169e77e84477f93fedd0c8a5454ee147cdde2193","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T19:01:24+08:00","subject":"style(www): compact forecast card and step rain durations by 6h","files_changed":["www/src/components/simulation/CalcPlanEditor.vue"],"branch":"master"}	2026-12-22T11:54:17.698Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:169e77e84477f93fedd0c8a5454ee147cdde2193	2026-12-22T11:54:17.698Z
fact_3fd52b4fe27c4c5eb389d79a161db23c	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	25a5083105bc07c6eb792d37b5335741fe7c8f5a	{"commit_sha":"25a5083105bc07c6eb792d37b5335741fe7c8f5a","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T18:55:51+08:00","subject":"feat(www): show forecast rain duration and mark dry forecast period","files_changed":["www/src/components/css/calc-plan.css","www/src/components/simulation/CalcPlanEditor.vue"],"branch":"master"}	2026-12-22T11:54:17.711Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:25a5083105bc07c6eb792d37b5335741fe7c8f5a	2026-12-22T11:54:17.711Z
fact_16532ec2df5d40338b30887c3883b966	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	c8356ad8d8d5057c8188b8e18ad520cc5217ae2f	{"commit_sha":"c8356ad8d8d5057c8188b8e18ad520cc5217ae2f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T18:53:06+08:00","subject":"fix(www): round rain series totals and disable forecast hand drawing","files_changed":["www/src/components/models/RainDraw.vue","www/src/components/simulation/CalcPlanEditor.vue"],"branch":"master"}	2026-12-22T11:54:17.725Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:c8356ad8d8d5057c8188b8e18ad520cc5217ae2f	2026-12-22T11:54:17.725Z
fact_25dcca5d81c2461cb8c17a3e257ffa5c	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	be1ab0c1127bb2d15a052bf491b7fff0aac7d11d	{"commit_sha":"be1ab0c1127bb2d15a052bf491b7fff0aac7d11d","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T18:34:17+08:00","subject":"fix(www): make hand rain series reactive and duration-based","files_changed":["www/src/components/models/RainDraw.vue","www/src/components/simulation/CalcPlanEditor.vue"],"branch":"master"}	2026-12-22T11:54:17.739Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:be1ab0c1127bb2d15a052bf491b7fff0aac7d11d	2026-12-22T11:54:17.739Z
fact_157772b5b5624f678bd8c890814812b1	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	cfbf513b3ce6f63e5ba2ea0e9cfed42c973ca9be	{"commit_sha":"cfbf513b3ce6f63e5ba2ea0e9cfed42c973ca9be","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T18:21:48+08:00","subject":"feat: simplify plan rain concepts and add plan copy/batch runs","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/simulation/CalcPlanEditor.vue","www/src/components/simulation/CalcPlanList.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.754Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:cfbf513b3ce6f63e5ba2ea0e9cfed42c973ca9be	2026-12-22T11:54:17.754Z
fact_7c8b246f25f94a76a46ba5f2e841a1e9	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d19de24c836da4527d978fd684c8915341c676a2	{"commit_sha":"d19de24c836da4527d978fd684c8915341c676a2","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T17:58:25+08:00","subject":"fix(www): reject stale units in region draft","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.770Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d19de24c836da4527d978fd684c8915341c676a2	2026-12-22T11:54:17.770Z
fact_807b576b162b40af8204f797b5f119c4	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	aa518f40b0e9e048d864e9962266ca55d77f58fa	{"commit_sha":"aa518f40b0e9e048d864e9962266ca55d77f58fa","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T17:44:51+08:00","subject":"fix(www): strengthen basin overlay colors","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.785Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:aa518f40b0e9e048d864e9962266ca55d77f58fa	2026-12-22T11:54:17.785Z
fact_e8ea53d876d242119944924c68968e13	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	200fd4c135334b51fc751cf7d3b5eabc45152b1f	{"commit_sha":"200fd4c135334b51fc751cf7d3b5eabc45152b1f","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T17:44:13+08:00","subject":"feat: rename calc unit from left panel","files_changed":["server-py/routers/calc_unit.py","www/src/api/calcUnits.js","www/src/components/css/CalcUnitPanel.css","www/src/components/map/CalcUnitPanel.vue"],"branch":"master"}	2026-12-22T11:54:17.799Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:200fd4c135334b51fc751cf7d3b5eabc45152b1f	2026-12-22T11:54:17.799Z
fact_5ebde050d44741a7851149cd4753cb5f	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	da69820f67c5829c601cb095212306f065b540f0	{"commit_sha":"da69820f67c5829c601cb095212306f065b540f0","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T17:41:21+08:00","subject":"feat: add approximate Hunan basin overlay","files_changed":["server-py/layers/registry.py","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.814Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:da69820f67c5829c601cb095212306f065b540f0	2026-12-22T11:54:17.814Z
fact_57394ce7b07c4d8d89655d4de7f9a805	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	b13f37ed1c7c5948b2b646ab38b222a8a4cfd023	{"commit_sha":"b13f37ed1c7c5948b2b646ab38b222a8a4cfd023","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T17:36:26+08:00","subject":"fix(www): topology layer defaults off","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.828Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:b13f37ed1c7c5948b2b646ab38b222a8a4cfd023	2026-12-22T11:54:17.828Z
fact_b690d8475780408086df0e3d40a88f33	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	4aad40b5fd2a815c9d8efed43e43b5b68cf045cd	{"commit_sha":"4aad40b5fd2a815c9d8efed43e43b5b68cf045cd","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T13:30:11+08:00","subject":"feat(www): add admin boundary toggle to layer panel","files_changed":["www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.843Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:4aad40b5fd2a815c9d8efed43e43b5b68cf045cd	2026-12-22T11:54:17.843Z
fact_5dc5e0b416fa4aa59ab05db4dde9b905	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	cf7a0f3a8a524c29eb813f08d0a76d4e923d90c5	{"commit_sha":"cf7a0f3a8a524c29eb813f08d0a76d4e923d90c5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T13:27:56+08:00","subject":"feat(www): collapsible vertical map layer panel","files_changed":["www/src/components/css/FullSimulation.css","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.858Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:cf7a0f3a8a524c29eb813f08d0a76d4e923d90c5	2026-12-22T11:54:17.858Z
fact_c40ce06a5efa478f9ac3577435e895b5	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	76495764c099836929405a0b9c2b452950767f07	{"commit_sha":"76495764c099836929405a0b9c2b452950767f07","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T13:23:56+08:00","subject":"feat(www): move layer controls onto map toolbar","files_changed":["www/src/components/simulation/FullSimulation.vue","www/src/components/simulation/SimHeader.vue"],"branch":"master"}	2026-12-22T11:54:17.873Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:76495764c099836929405a0b9c2b452950767f07	2026-12-22T11:54:17.873Z
fact_a288baca1a964a6e8dabb3e7626ee7b6	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	a7447afa6ae7d137cc681bab1e36db9b19120ba1	{"commit_sha":"a7447afa6ae7d137cc681bab1e36db9b19120ba1","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T13:15:28+08:00","subject":"fix(simulation): apply saved plan rain series and align rain draw segment start","files_changed":["www/src/components/simulation/CalcPlanEditor.vue","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.889Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:a7447afa6ae7d137cc681bab1e36db9b19120ba1	2026-12-22T11:54:17.889Z
fact_8114cecfb7104dd1b913c82fed74f9b8	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	75d6f043e68be1aabc1670f17815767830158066	{"commit_sha":"75d6f043e68be1aabc1670f17815767830158066","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T12:18:31+08:00","subject":"fix(layers): use unit NODE LGTD/LTTD and bypass stale scope cache","files_changed":["server-py/routers/layers.py","server-py/scripts/build_layers_geojson.py","server-py/scripts/build_river_map_geojson.py"],"branch":"master"}	2026-12-22T11:54:17.904Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:75d6f043e68be1aabc1670f17815767830158066	2026-12-22T11:54:17.904Z
fact_6c2771d0f987422ea99db9dfe30f0298	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	d829b8239c67aaa665f663b8a6e387a0c55ab894	{"commit_sha":"d829b8239c67aaa665f663b8a6e387a0c55ab894","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T12:03:50+08:00","subject":"fix(river-map): fallback node coords and keep river layers above unit fill","files_changed":["server-py/routers/river_map.py","www/src/components/simulation/FullSimulation.vue"],"branch":"master"}	2026-12-22T11:54:17.918Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:d829b8239c67aaa665f663b8a6e387a0c55ab894	2026-12-22T11:54:17.918Z
fact_a78ec2e4e6004f32adec31118175d00b	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	1a5adfa9b7865e592a4c329d901f1997ea978607	{"commit_sha":"1a5adfa9b7865e592a4c329d901f1997ea978607","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T11:55:46+08:00","subject":"fix(calc_unit): pad precip columns to STIDX for independent runs","files_changed":["server-py/calc_unit/calc_unit_model.py","server-py/calc_unit/tests/test_calc_unit_model.py"],"branch":"master"}	2026-12-22T11:54:17.932Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:1a5adfa9b7865e592a4c329d901f1997ea978607	2026-12-22T11:54:17.932Z
fact_e8e1ea522adb43a88a27fd8a125535d2	prj_1a36171822df45cd845e51349a3802e1	repo_b2b48ad72a394838b5ff1254ab1938e6	git	commit	20a4ff3ff41ab453eeec130c2a936d3a85e0add5	{"commit_sha":"20a4ff3ff41ab453eeec130c2a936d3a85e0add5","author_name":"Hermes Agent","author_email":"hermas@radar.local","committed_at":"2026-12-07T11:24:23+08:00","subject":"fix(river-map): default static geojson generation to instance unit type","files_changed":["functions.yaml","server-py/scripts/build_river_map_geojson.py"],"branch":"master"}	2026-12-22T11:54:17.946Z	\N	git:commit:repo_b2b48ad72a394838b5ff1254ab1938e6:20a4ff3ff41ab453eeec130c2a936d3a85e0add5	2026-12-22T11:54:17.946Z
\.


--
-- Data for Name: feedback_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.feedback_items (feedback_id, project_id, actor_id, kind, title, body, expected, actual, steps, page_url, browser, app_version, severity, status, source, tags, attachments, linked_requirement_id, linked_task_id, resolution_note, triaged_by, triaged_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: impact_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.impact_items (impact_item_id, change_id, source_type, source_id, target_type, target_id, assessment_status, resolution, reason, owner_id, owner_source, updated_at, created_at) FROM stdin;
imp_f9d4bcdd122c4f2eb64193af093ae872	\N	artifact	art_8c2df6c446b94a719806aeb22e40bf4e	task	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	to_check	pending	契约新增订单详情接口，需确认该任务是否受影响。	演示	\N	2026-11-19T09:09:47.321Z	2026-11-19T09:09:47.321Z
\.


--
-- Data for Name: incidents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.incidents (incident_id, project_id, title, severity, status, impact, root_cause, mitigation, timeline, related_task_ids, related_requirement_id, reported_by, reported_at, resolved_at, resolved_by, created_at, updated_at) FROM stdin;
inc_d295fa0829d54fb48faea11cbcc76005	prj_self_superagentpluscloud	旧库启动报 no such column: assignee_id	major	resolved	P6 之前的旧库无法升级启动	schema.sql 的 idx_tasks_assignee 在补列之前执行	索引创建移到补列之后	[{"at":"2026-12-22T10:47:23.644Z","text":"已修复并补测试","actor":"act_self_dev"}]	[]	\N	act_self_dev	2026-12-22T10:47:23.593Z	2026-12-22T10:47:23.644Z	act_self_dev	2026-12-22T10:47:23.593Z	2026-12-22T10:47:23.644Z
inc_acfd9218607848919315268c1c16a1d2	prj_self_superagentpluscloud	PATCH /projects/:id 只改容量会重置两个 SLA	minor	resolved	设置页保存容量后评审/指派 SLA 被重置	路由对未传字段一律写 null	只传本次显式给出的字段	[{"at":"2026-12-22T10:47:23.725Z","text":"已修复并补测试","actor":"act_self_dev"}]	[]	\N	act_self_dev	2026-12-22T10:47:23.686Z	2026-12-22T10:47:23.725Z	act_self_dev	2026-12-22T10:47:23.686Z	2026-12-22T10:47:23.725Z
\.


--
-- Data for Name: judgment_points; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.judgment_points (judgment_id, requirement_id, text, verdict, reason, judged_by, judged_at, order_index, created_by, created_at) FROM stdin;
jdg_a1652b0b534b4e0aac0aebe2a7a8991e	req_c1224e7157924af3a599be112ff81885	预警应通用化	undecided	\N	\N	\N	0	\N	2026-12-01T11:31:09.035Z
jdg_96d6dcb783684b6da0bf2336163f50c8	req_c1224e7157924af3a599be112ff81885	先做雨量	undecided	\N	\N	\N	1	\N	2026-12-01T11:31:09.038Z
jdg_fb020a17e93f4cd79cd17a645fbc26a3	req_7e7aa6cec48f47349aee9ed0764fb23e	预警应通用化	reasonable	会议决定	验收	2026-12-01T11:31:23.729Z	0	\N	2026-12-01T11:31:23.702Z
jdg_ad10757cf20a4f06922e3540baf2c33a	req_7e7aa6cec48f47349aee9ed0764fb23e	先做雨量	unreasonable	会议决定	验收	2026-12-01T11:31:23.770Z	1	\N	2026-12-01T11:31:23.704Z
\.


--
-- Data for Name: llm_model_grants; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.llm_model_grants (grant_id, model_id, actor_id, granted_at, granted_by) FROM stdin;
grt_bac271552dbd4b249be2491365e715e6	llm_19a88731700b4a4789554f5ab187236f	act_841947fa40ed46809e04cbfd4763bf8c	2026-12-23T07:51:34.956Z	act_3f97270547c6444693cfab5e6d566a37
\.


--
-- Data for Name: llm_models; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.llm_models (model_id, name, provider, base_url, api_key, model, is_default, status, created_at, updated_at) FROM stdin;
llm_19a88731700b4a4789554f5ab187236f	美团	deepseek	https://api.longcat.chat/openai/v1	ak_2Ip5tg3Ug4EU0dV52L5Xg4sq7PP2U	LongCat-2.6-Flash-Preview	t	active	2026-12-23T07:49:17.326Z	2026-12-23T07:49:17.326Z
\.


--
-- Data for Name: llm_usage_logs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.llm_usage_logs (log_id, actor_id, model_id, model, ip, prompt_tokens, completion_tokens, latency_ms, status, created_at) FROM stdin;
log_f7551f82dc374b1ca4d182ed5223ebce	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	127.0.0.1	0	0	0	ip_blocked	2026-12-23T08:09:07.684Z
log_72b277fd1963428aa8a89fcb7c338df7	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	127.0.0.1	0	0	90	upstream_error	2026-12-23T08:10:23.236Z
log_e69fdddd40d6462aa2a7ad0d42753584	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	127.0.0.1	10	20	987	ok	2026-12-23T08:11:01.926Z
log_634a6e32adc14db9b556be86b5bc4984	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	127.0.0.1	9	10	882	ok	2026-12-23T08:25:17.194Z
log_6f575ad4b14546319d76d3f8f5d551fb	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	127.0.0.1	9	10	787	ok	2026-12-23T08:25:18.012Z
log_b981ea1eb0b145bb9458b851b1a1a5ac	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	0	ip_blocked	2026-12-23T08:26:00.367Z
log_1168d21dcdd5481cb159405ac620947a	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	0	ip_blocked	2026-12-23T08:26:00.382Z
log_1c100c1f9c374c6c842dc993339f44f9	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	0	ip_blocked	2026-12-23T08:27:11.370Z
log_29c7833d637f424f9203dfeac2c4a330	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1208	ok	2026-12-23T08:38:28.548Z
log_1fa1dc1d8f5146dd8b3a18aab352ad95	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1558	ok	2026-12-23T08:38:30.613Z
log_e7224a7850784342b7248a03a91d13f5	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	908	ok	2026-12-23T08:38:32.583Z
log_08ca3c78013049bca862661d23330ba9	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	903	ok	2026-12-23T08:38:35.590Z
log_d8d20cfff6cf4fa587de3e0f5bbcbf77	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	905	ok	2026-12-23T08:38:40.317Z
log_35b63437da7747feba35b796636a1485	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	952	ok	2026-12-23T08:38:49.274Z
log_f21e033f8c414383b2bf5d93cde7a107	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	127.0.0.1	0	0	583	ok	2026-12-23T08:39:20.409Z
log_e1255aacf85f4193b263c24cae96d741	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	127.0.0.1	0	0	578	ok	2026-12-23T08:39:43.449Z
log_d25b6d0091de48f9b27a05b82eaae520	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	836	ok	2026-12-23T08:40:13.023Z
log_7a1a383e20984edcbf931ca211d1ae05	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	696	ok	2026-12-23T08:40:24.182Z
log_d5071e01204d444f97fde699cd869325	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	9654	ok	2026-12-23T08:50:05.858Z
log_b49ae8763b814c76be5049592143bc53	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	127.0.0.1	152	44	888	ok	2026-12-23T08:51:50.692Z
log_2abb8c78421c431a9a8aabdb01d02684	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	9106	ok	2026-12-23T08:52:25.373Z
log_02ae20ac7e614cb7bc326835aeddb800	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1937	ok	2026-12-23T08:53:29.018Z
log_b5e43f9a149b4f1e885cf9b96833018d	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1622	ok	2026-12-23T08:53:33.066Z
log_e9aa1a8a6e3a49879948b3925456f7a3	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1599	ok	2026-12-23T08:53:34.959Z
log_d7f55ded0f4b48339ca5f1807bf0d91b	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1581	ok	2026-12-23T08:53:56.357Z
log_24ba7050adb3475b9deea616b262e4d2	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	3597	ok	2026-12-23T08:54:08.070Z
log_7c3912dea61348acb64e57ab8d36a658	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	2420	ok	2026-12-23T08:54:35.668Z
log_86852375560a4cb8bc2ae6ee2dd27c73	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1822	ok	2026-12-23T08:54:39.616Z
log_2ca301cab4804d91b6ae3899f6f0164c	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1641	ok	2026-12-23T08:54:46.338Z
log_40e53538ea804904bdc0438d314e4b92	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1575	ok	2026-12-23T08:54:48.488Z
log_e7a49441bc2c4274a030d7253f35909b	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1893	ok	2026-12-23T08:55:13.345Z
log_0cc663369745494ea5e191fdf90b3911	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	2076	ok	2026-12-23T08:55:45.859Z
log_eb8f97d053354c54823c4c329a6da0b4	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	2202	ok	2026-12-23T08:56:11.624Z
log_f8aab62305644d71904efd7fb97f10d5	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1783	ok	2026-12-23T08:56:22.495Z
log_366764c40fed489cb39c5b3e598cc658	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1544	ok	2026-12-23T08:56:29.027Z
log_d00d6bc0034d42579ecf20e2c649f96d	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1842	ok	2026-12-23T08:56:32.050Z
log_8e037a4553a44178b276f35b9c302f43	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1820	ok	2026-12-23T08:57:01.328Z
log_6a53515427af4782b67c45e64d56503e	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1616	ok	2026-12-23T08:57:22.178Z
log_e923b046a5c14e38b3a99fde3e925583	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1572	ok	2026-12-23T08:57:51.609Z
log_44b97d9304d44fbe8ac0b021fb842061	act_841947fa40ed46809e04cbfd4763bf8c	llm_19a88731700b4a4789554f5ab187236f	美团	192.168.0.179	0	0	1577	ok	2026-12-23T08:57:57.838Z
\.


--
-- Data for Name: material_extractions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.material_extractions (extraction_id, material_id, kind, payload, raw_response, model, status, accepted_ref, created_by, created_at, accepted_at) FROM stdin;
\.


--
-- Data for Name: materials; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.materials (material_id, project_id, title, kind, content, source_ref, created_by, created_at) FROM stdin;
mat_3e262de7b1ed438ca0147f90a4141bd4	prj_cbc7f98fa1aa4512940854c7c8056e9a	演示会议纪要	meeting	会议主题：订单导出与接口前缀调整\n一、背景\n导出接口超时。\n二、结论\n1. 统一响应包络。\n2. 前缀统一 /sap-cloud。\n三、待确认\n重试次数待定。	demo://meeting/2026-11-19	演示	2026-11-19T09:09:47.112Z
\.


--
-- Data for Name: notification_prefs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notification_prefs (actor_id, kind, enabled) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notifications (notification_id, actor_id, project_id, kind, title, body, ref_type, ref_id, dedupe_key, created_at, read_at) FROM stdin;
ntf_72f9fff1bb6949e791ad75e2486220ca	act_841947fa40ed46809e04cbfd4763bf8c	prj_1a36171822df45cd845e51349a3802e1	decision_required	待判断需求：整理数据目录文件结构	需求 req_941ca4d23e6e4bf98a84bfefe28b2bef 需要确认接受、改级或追问。	requirement	req_941ca4d23e6e4bf98a84bfefe28b2bef	decision_required:requirement:req_941ca4d23e6e4bf98a84bfefe28b2bef:act_841947fa40ed46809e04cbfd4763bf8c	2026-12-23T10:25:48.992Z	\N
ntf_00b781a6e0184bff89ad53651fe49930	act_e7ba4baf9b5f484c92ae64b3f294938f	prj_1a36171822df45cd845e51349a3802e1	decision_required	待判断需求：整理数据目录文件结构	需求 req_941ca4d23e6e4bf98a84bfefe28b2bef 需要确认接受、改级或追问。	requirement	req_941ca4d23e6e4bf98a84bfefe28b2bef	decision_required:requirement:req_941ca4d23e6e4bf98a84bfefe28b2bef:act_e7ba4baf9b5f484c92ae64b3f294938f	2026-12-23T10:25:49.001Z	\N
ntf_d59ff42935ff4e60b1f710f3590153e8	act_599e718286f04a5e8ba99a98f7e451a4	prj_1a36171822df45cd845e51349a3802e1	decision_required	待判断需求：整理数据目录文件结构	需求 req_941ca4d23e6e4bf98a84bfefe28b2bef 需要确认接受、改级或追问。	requirement	req_941ca4d23e6e4bf98a84bfefe28b2bef	decision_required:requirement:req_941ca4d23e6e4bf98a84bfefe28b2bef:act_599e718286f04a5e8ba99a98f7e451a4	2026-12-23T10:25:49.008Z	\N
ntf_ec3e339d5cdf4c6e8bba91fc0dbba7c1	act_101a8394cfdf434a9d60b0f1592ff834	prj_1a36171822df45cd845e51349a3802e1	decision_required	待判断需求：整理数据目录文件结构	需求 req_941ca4d23e6e4bf98a84bfefe28b2bef 需要确认接受、改级或追问。	requirement	req_941ca4d23e6e4bf98a84bfefe28b2bef	decision_required:requirement:req_941ca4d23e6e4bf98a84bfefe28b2bef:act_101a8394cfdf434a9d60b0f1592ff834	2026-12-23T10:25:49.015Z	\N
ntf_38558b87d0994c33bc4900bd2b892153	act_841947fa40ed46809e04cbfd4763bf8c	prj_1a36171822df45cd845e51349a3802e1	decision_required	待判断需求：不理解时空变源这个模型 希望能够有个文档详细说名一下	需求 req_cf274659eb6845c996a98acb98c8f7db 需要确认接受、改级或追问。	requirement	req_cf274659eb6845c996a98acb98c8f7db	decision_required:requirement:req_cf274659eb6845c996a98acb98c8f7db:act_841947fa40ed46809e04cbfd4763bf8c	2026-12-23T10:29:54.418Z	2026-12-24T06:07:17.392Z
ntf_91d02ec1d32446289fa769e9ae60ec9e	act_e7ba4baf9b5f484c92ae64b3f294938f	prj_1a36171822df45cd845e51349a3802e1	decision_required	待判断需求：不理解时空变源这个模型 希望能够有个文档详细说名一下	需求 req_cf274659eb6845c996a98acb98c8f7db 需要确认接受、改级或追问。	requirement	req_cf274659eb6845c996a98acb98c8f7db	decision_required:requirement:req_cf274659eb6845c996a98acb98c8f7db:act_e7ba4baf9b5f484c92ae64b3f294938f	2026-12-23T10:29:54.434Z	\N
ntf_9e14de6284fa493ea9c81e4416601000	act_599e718286f04a5e8ba99a98f7e451a4	prj_1a36171822df45cd845e51349a3802e1	decision_required	待判断需求：不理解时空变源这个模型 希望能够有个文档详细说名一下	需求 req_cf274659eb6845c996a98acb98c8f7db 需要确认接受、改级或追问。	requirement	req_cf274659eb6845c996a98acb98c8f7db	decision_required:requirement:req_cf274659eb6845c996a98acb98c8f7db:act_599e718286f04a5e8ba99a98f7e451a4	2026-12-23T10:29:54.450Z	\N
ntf_7831099baafd475e938b1fd5553f210e	act_101a8394cfdf434a9d60b0f1592ff834	prj_1a36171822df45cd845e51349a3802e1	decision_required	待判断需求：不理解时空变源这个模型 希望能够有个文档详细说名一下	需求 req_cf274659eb6845c996a98acb98c8f7db 需要确认接受、改级或追问。	requirement	req_cf274659eb6845c996a98acb98c8f7db	decision_required:requirement:req_cf274659eb6845c996a98acb98c8f7db:act_101a8394cfdf434a9d60b0f1592ff834	2026-12-23T10:29:54.466Z	\N
\.


--
-- Data for Name: outbox; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.outbox (event_id, topic, payload, created_at, available_at, attempts, last_error, delivered_at) FROM stdin;
obx_cd69d9c521e74b18800bc24d2116af15	decision.confirmed	{"event_id":"evt_5cee4f9b4871489b869ff7e6d72f6dc5","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"decision","object_id":"dec_e7d567ceb063420b93d9fe726b8153e6","event_type":"decision.confirmed","actor":"演示负责人","occurred_at":"2026-11-19T07:03:34.900Z","reason":"统一 URL 属于公共接口约定，影响全部调用方。","refs":["req_9ef67e6ca2594673b370aec02df492e6"]}	2026-11-19T07:03:34.942Z	2026-11-19T07:03:34.942Z	0	\N	\N
obx_5ac4cd0cb03a4329ae8c41b60bd06284	claim.claimed	{"event_id":"evt_34e532fb73f0406cad91c186a1e2edeb","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"task","object_id":"task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","event_type":"claim.claimed","actor":"演示开发者A","occurred_at":"2026-11-19T07:03:34.987Z","reason":"认领任务","refs":["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","clm_21e8d0e12a4349a9a219c44556c4e713"]}	2026-11-19T07:03:34.988Z	2026-11-19T07:03:34.988Z	0	\N	\N
obx_2089b8a7b06b4f4f94a6fa8bb73f55d3	submission.created	{"event_id":"evt_cdf7a8c6f4ea4a5b87e4ad154ca158a8","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"submission","object_id":"sub_92cab1653f86405eaac692b5bc922f28","event_type":"submission.created","actor":"演示开发者A","occurred_at":"2026-11-19T07:03:35.002Z","reason":"完成接口前缀迁移，但遗漏页面深链回落。","refs":["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","clm_21e8d0e12a4349a9a219c44556c4e713"]}	2026-11-19T07:03:35.005Z	2026-11-19T07:03:35.005Z	0	\N	\N
obx_d61ce94784944c59a5c18ff7cd06ff0f	review.rejected	{"event_id":"evt_b86440ce71a7452f896b29160f5f8811","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"review","object_id":"rev_b7ab1b313a264f6a870a7a38a3574095","event_type":"review.rejected","actor":"演示评审者","occurred_at":"2026-11-19T07:03:35.024Z","reason":"未满足“新前缀下深链刷新可用”。","refs":["sub_92cab1653f86405eaac692b5bc922f28","task_f98ac1bf61444b5d9e18aa2b1c7dfa9c"]}	2026-11-19T07:03:35.028Z	2026-11-19T07:03:35.028Z	0	\N	\N
obx_b109b75167c64f98861d28fba83d1ee8	claim.claimed	{"event_id":"evt_728d63cc7c1447ee90cd523200f16b7a","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"task","object_id":"task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","event_type":"claim.claimed","actor":"演示开发者B","occurred_at":"2026-11-19T07:03:35.051Z","reason":"认领任务","refs":["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","clm_fbda24376e754f02ad1719aca2725ed7"]}	2026-11-19T07:03:35.052Z	2026-11-19T07:03:35.052Z	0	\N	\N
obx_03c08da32a524786b3ac3c2b57f87811	submission.created	{"event_id":"evt_78b84828ed134f2a813319c8a1eba9ff","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"submission","object_id":"sub_9eab7438fc8e45bf8f3d577f1f647917","event_type":"submission.created","actor":"演示开发者B","occurred_at":"2026-11-19T07:03:35.065Z","reason":"补齐 SPA 深链回落并完成旧路径迁移提示。","refs":["task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","clm_fbda24376e754f02ad1719aca2725ed7"]}	2026-11-19T07:03:35.067Z	2026-11-19T07:03:35.067Z	0	\N	\N
obx_b6afb4697c5f406d9c5e4308a3c16d4d	review.confirmed	{"event_id":"evt_5d0e9f5257874c6b9cddd29ec65df333","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"review","object_id":"rev_4de684bc10a5471b82a18ff320af320d","event_type":"review.confirmed","actor":"演示评审者","occurred_at":"2026-11-19T07:03:35.086Z","reason":"两条完成条件均已满足。","refs":["sub_9eab7438fc8e45bf8f3d577f1f647917","task_f98ac1bf61444b5d9e18aa2b1c7dfa9c"]}	2026-11-19T07:03:35.090Z	2026-11-19T07:03:35.090Z	0	\N	\N
obx_c50e7bc0595a4d8fbf8152e5142d4a53	claim.expired	{"event_id":"evt_27df5a74561f42b08042e0bfef6c01d3","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"task","object_id":"task_f98ac1bf61444b5d9e18aa2b1c7dfa9c","event_type":"claim.expired","actor":"演示开发者B","occurred_at":"2026-11-19T09:05:45.275Z","reason":"lease_expired","refs":["clm_fbda24376e754f02ad1719aca2725ed7"]}	2026-11-19T09:05:45.303Z	2026-11-19T09:05:45.303Z	0	\N	\N
obx_72f48826940845da82b3ffe35d097df0	artifact.published	{"event_id":"evt_b0aece9869c74d3bbd410ce9f360aa00","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"artifact","object_id":"art_619699d8f9b94d1e8d292f6c63989a63","event_type":"artifact.published","actor":"演示","occurred_at":"2026-11-19T09:09:47.091Z","reason":"首版","refs":[]}	2026-11-19T09:09:47.093Z	2026-11-19T09:09:47.093Z	0	\N	\N
obx_3b301f0f2a7f4a7ea2ae0af8366acc32	artifact.published	{"event_id":"evt_5f739665278743cc927d55fc8618386e","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"artifact","object_id":"art_8c2df6c446b94a719806aeb22e40bf4e","event_type":"artifact.published","actor":"演示","occurred_at":"2026-11-19T09:09:47.292Z","reason":"新增详情接口","refs":["art_619699d8f9b94d1e8d292f6c63989a63"]}	2026-11-19T09:09:47.294Z	2026-11-19T09:09:47.294Z	0	\N	\N
obx_cd3ac42c944b435e8e153c33d967c9ce	claim.claimed	{"event_id":"evt_e1e227c823364b428d7c5bbbdce26f0a","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"task","object_id":"task_fb908fa93cd54e9a8b61401bd9c6ed58","event_type":"claim.claimed","actor":"验收人","occurred_at":"2026-12-01T08:26:02.134Z","reason":"认领任务","refs":["task_fb908fa93cd54e9a8b61401bd9c6ed58","clm_b0796d7e568a4b449c31848879ea89f8"]}	2026-12-01T08:26:02.135Z	2026-12-01T08:26:02.135Z	0	\N	\N
obx_75d0ee53a39946d38ce89e528f200762	submission.created	{"event_id":"evt_707d86e193a04287a2e9ca64ac1067fd","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"submission","object_id":"sub_a554dc69fc6143c3bd7df99109bb6e0b","event_type":"submission.created","actor":"验收人","occurred_at":"2026-12-01T08:26:02.159Z","reason":"完成","refs":["task_fb908fa93cd54e9a8b61401bd9c6ed58","clm_b0796d7e568a4b449c31848879ea89f8"]}	2026-12-01T08:26:02.168Z	2026-12-01T08:26:02.168Z	0	\N	\N
obx_0b699b53f94046208b598375c9803a9b	review.confirmed	{"event_id":"evt_5f00d59837a44750864ecb5b735f23cd","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"review","object_id":"rev_6f4e45082dae4879b299513d9e585205","event_type":"review.confirmed","actor":"验收评审","occurred_at":"2026-12-01T08:26:02.232Z","reason":null,"refs":["sub_a554dc69fc6143c3bd7df99109bb6e0b","task_fb908fa93cd54e9a8b61401bd9c6ed58"]}	2026-12-01T08:26:02.240Z	2026-12-01T08:26:02.240Z	0	\N	\N
obx_6cf96f62a52c487b82c35ebbbd33fe66	claim.claimed	{"event_id":"evt_ed406c483e6544dfb1e784e7890876a0","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"task","object_id":"task_673959f7e87c4a909b7284dccc9e4d29","event_type":"claim.claimed","actor":"验收人","occurred_at":"2026-12-01T09:00:29.279Z","reason":"认领任务","refs":["task_673959f7e87c4a909b7284dccc9e4d29","clm_262c1377efb440e8971d416ae916d151"]}	2026-12-01T09:00:29.280Z	2026-12-01T09:00:29.280Z	0	\N	\N
obx_a0cfef83b8424ca69ca110623a763c8f	submission.created	{"event_id":"evt_0a279725e9b4421aa1919f6949cf59f2","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"submission","object_id":"sub_bfaf435d397d41afb3a8620256909eba","event_type":"submission.created","actor":"验收人","occurred_at":"2026-12-01T09:00:29.306Z","reason":"改了点东西","refs":["task_673959f7e87c4a909b7284dccc9e4d29","clm_262c1377efb440e8971d416ae916d151"]}	2026-12-01T09:00:29.314Z	2026-12-01T09:00:29.314Z	0	\N	\N
obx_52e707f3e8474946adcd610dd2f80230	decision.confirmed	{"event_id":"evt_1dc4a43075ad4192aef6269ffa3e7395","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"decision","object_id":"dec_599b103a57c344b1abd8e1ecdd99a310","event_type":"decision.confirmed","actor":"验收","occurred_at":"2026-12-01T11:31:23.805Z","reason":"x","refs":["req_7e7aa6cec48f47349aee9ed0764fb23e"]}	2026-12-01T11:31:23.865Z	2026-12-01T11:31:23.865Z	0	\N	\N
obx_1713901cbd784689abdef1fa0c99b864	claim.expired	{"event_id":"evt_2c290a8ab805438ca251bbb2335afb35","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"task","object_id":"task_fb908fa93cd54e9a8b61401bd9c6ed58","event_type":"claim.expired","actor":"验收人","occurred_at":"2026-12-22T10:26:45.692Z","reason":"lease_expired","refs":["clm_b0796d7e568a4b449c31848879ea89f8"]}	2026-12-22T10:26:45.808Z	2026-12-22T10:26:45.808Z	0	\N	\N
obx_bd11ed13ec7a463f819424150c9f9d4d	claim.expired	{"event_id":"evt_24f9e17cbf904e4e892d56e131d77d64","project_id":"prj_cbc7f98fa1aa4512940854c7c8056e9a","object_type":"task","object_id":"task_673959f7e87c4a909b7284dccc9e4d29","event_type":"claim.expired","actor":"验收人","occurred_at":"2026-12-22T10:26:45.813Z","reason":"lease_expired","refs":["clm_262c1377efb440e8971d416ae916d151"]}	2026-12-22T10:26:45.816Z	2026-12-22T10:26:45.816Z	0	\N	\N
obx_7338af1742404582b2a43bce7f45f8ca	claim.claimed	{"event_id":"evt_a8b6bd11237b41fdb8522ff1a52707fb","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_dbd73b5c03ce4e24b407ae448195a006","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:32:27.069Z","reason":"认领任务","refs":["task_dbd73b5c03ce4e24b407ae448195a006","clm_1237ee2e57484c398c3d9e1475f6f2c6"]}	2026-12-22T10:32:27.092Z	2026-12-22T10:32:27.092Z	0	\N	\N
obx_a2d2ee0c1b29418698c39c53543c06f0	claim.claimed	{"event_id":"evt_6387ef5a3aea40448976ab5f64647dda","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_5d6a003c1e6e4cf991c9ff47d3b5589b","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:33:06.203Z","reason":"认领任务","refs":["task_5d6a003c1e6e4cf991c9ff47d3b5589b","clm_43ace23a903a4044a6a1ae7598bb0be6"]}	2026-12-22T10:33:06.211Z	2026-12-22T10:33:06.211Z	0	\N	\N
obx_150e02efd85a4acc9581d9ca7a56179f	claim.claimed	{"event_id":"evt_1df21fa5b02640089b4df9f8220b8705","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_071ad9d197da4aabb540c6da6c7037db","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:33:30.445Z","reason":"认领任务","refs":["task_071ad9d197da4aabb540c6da6c7037db","clm_465e608b2b744dbf998e53591e32bfe5"]}	2026-12-22T10:33:30.447Z	2026-12-22T10:33:30.447Z	0	\N	\N
obx_dd855576f4284890ae0c6419e78bfbc8	submission.created	{"event_id":"evt_fe1fc736273b4af69d7d702bdac3789d","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_8b7eb51a24cd4c0e84843309d65c5523","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:33:30.471Z","reason":"docs: 推荐核心概念重做，明确现状/要做/不要做","refs":["task_071ad9d197da4aabb540c6da6c7037db","clm_465e608b2b744dbf998e53591e32bfe5"]}	2026-12-22T10:33:30.473Z	2026-12-22T10:33:30.473Z	0	\N	\N
obx_829ae7296d934b95b162f5933310e156	claim.claimed	{"event_id":"evt_5d1de059ac25443581a829c7956fd4e5","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_b59de46c050b45c18fe9b0d4b80dd60f","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:33:56.054Z","reason":"认领任务","refs":["task_b59de46c050b45c18fe9b0d4b80dd60f","clm_3430bb2f7399450598ba579ebab5c951"]}	2026-12-22T10:33:56.055Z	2026-12-22T10:33:56.055Z	0	\N	\N
obx_c01ea805086848239a000bbc5ba1a5a0	submission.created	{"event_id":"evt_a3cdbf0387c94f38ae7d25674bd348f3","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_fc32d3e5fa224ae0b3e93e585c11bc69","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:33:56.065Z","reason":"docs: 推荐核心概念重做，明确现状/要做/不要做","refs":["task_b59de46c050b45c18fe9b0d4b80dd60f","clm_3430bb2f7399450598ba579ebab5c951"]}	2026-12-22T10:33:56.068Z	2026-12-22T10:33:56.068Z	0	\N	\N
obx_0849759b843a4b23b4ae229dc8aeed63	claim.claimed	{"event_id":"evt_cbb5ef478ac84a7598f3de1a31659bda","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_dd4b1cd23a6e4f7f91d28663b8559996","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:14.618Z","reason":"认领任务","refs":["task_dd4b1cd23a6e4f7f91d28663b8559996","clm_ef2ab6220d6246848416242b5a75014f"]}	2026-12-22T10:34:14.620Z	2026-12-22T10:34:14.620Z	0	\N	\N
obx_184397ec82da437aacc76a4fd6055054	submission.created	{"event_id":"evt_a770c3960a9245dcacbb1ec149016c3e","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_8084954bad494bec8e29c8a66070f1c0","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:14.642Z","reason":"docs: 推荐核心概念重做，明确现状/要做/不要做","refs":["task_dd4b1cd23a6e4f7f91d28663b8559996","clm_ef2ab6220d6246848416242b5a75014f"]}	2026-12-22T10:34:14.648Z	2026-12-22T10:34:14.648Z	0	\N	\N
obx_2487015e8e3d4df395d13b9061c4f5f1	claim.claimed	{"event_id":"evt_112d759661d345daa4b89324a5cb3023","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_0195fa9782134060aeadf6cdbdeb0797","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:24.867Z","reason":"认领任务","refs":["task_0195fa9782134060aeadf6cdbdeb0797","clm_d56869257d824caa8eda5d120b8f6e6d"]}	2026-12-22T10:34:24.877Z	2026-12-22T10:34:24.877Z	0	\N	\N
obx_676f0ff99c93481f9d8cd1c675d81c9c	submission.created	{"event_id":"evt_a076744ab0bc4295af1f83e7ef917afc","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_941d71fcad494aa7873617092b707e23","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:24.915Z","reason":"docs: 推荐核心概念重做，明确现状/要做/不要做","refs":["task_0195fa9782134060aeadf6cdbdeb0797","clm_d56869257d824caa8eda5d120b8f6e6d"]}	2026-12-22T10:34:24.936Z	2026-12-22T10:34:24.936Z	0	\N	\N
obx_3b2a667c04144dc08508c85678698c02	review.confirmed	{"event_id":"evt_148641e5e16a489cae9e389912fbab5e","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_76df786134494ce29cf0d5b33f6c26ed","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:24.955Z","reason":null,"refs":["sub_941d71fcad494aa7873617092b707e23","task_0195fa9782134060aeadf6cdbdeb0797"]}	2026-12-22T10:34:24.961Z	2026-12-22T10:34:24.961Z	0	\N	\N
obx_c3ba51545539492fb817fb5d88ef51cf	claim.claimed	{"event_id":"evt_5fb846d64e16437fb7f34da02b738499","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_ad7c4ac53cd54d8a9a3f1f83e153306a","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.115Z","reason":"认领任务","refs":["task_ad7c4ac53cd54d8a9a3f1f83e153306a","clm_abf5841df9b94da29798bd8e3f78ed5c"]}	2026-12-22T10:34:25.115Z	2026-12-22T10:34:25.115Z	0	\N	\N
obx_b2f3aa172500488997f952b1c8d937c3	submission.created	{"event_id":"evt_537c02fa1b4f4173b7b15aff080057a6","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_78b1f33a73cc4ca79e0b3047a6d08f32","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.124Z","reason":"docs: 需求=任务、不记工时、阶段不硬卡","refs":["task_ad7c4ac53cd54d8a9a3f1f83e153306a","clm_abf5841df9b94da29798bd8e3f78ed5c"]}	2026-12-22T10:34:25.126Z	2026-12-22T10:34:25.126Z	0	\N	\N
obx_e64045dbab6440a8a4f25a7c4bb43167	review.confirmed	{"event_id":"evt_06afa99feab447168c0085d4a87beaeb","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_d5eba74984d2448c8aaa88872aee8597","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:25.136Z","reason":null,"refs":["sub_78b1f33a73cc4ca79e0b3047a6d08f32","task_ad7c4ac53cd54d8a9a3f1f83e153306a"]}	2026-12-22T10:34:25.138Z	2026-12-22T10:34:25.138Z	0	\N	\N
obx_273b35912f2f4b1794cd25ea22f3d3e4	claim.claimed	{"event_id":"evt_c0631bc43259489abd709ac6d4e72c74","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_c181e44a9d36428580e7a95a1c177d56","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.242Z","reason":"认领任务","refs":["task_c181e44a9d36428580e7a95a1c177d56","clm_8aa566fc44264e8d8a642c7a82299ab7"]}	2026-12-22T10:34:25.243Z	2026-12-22T10:34:25.243Z	0	\N	\N
obx_bbc70ef59d3e474c81ed03103bff743a	submission.created	{"event_id":"evt_ce0f88aaf3e448a4948b78812fbabc5a","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_9b5a485275474ded8aac4478d590a424","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.254Z","reason":"docs: 多仓库关联 + 工作负载按承接需求数 + 清理假设/待确认","refs":["task_c181e44a9d36428580e7a95a1c177d56","clm_8aa566fc44264e8d8a642c7a82299ab7"]}	2026-12-22T10:34:25.257Z	2026-12-22T10:34:25.257Z	0	\N	\N
obx_ea75a3d2a08740d791972427a950355a	review.confirmed	{"event_id":"evt_37b5112ac90d4716ab215f89decb2c12","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_d71d9624d4e14a94ab135ee3bba05195","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:25.268Z","reason":null,"refs":["sub_9b5a485275474ded8aac4478d590a424","task_c181e44a9d36428580e7a95a1c177d56"]}	2026-12-22T10:34:25.270Z	2026-12-22T10:34:25.270Z	0	\N	\N
obx_cb19e0a64dde4eadb0b8b3352fcf181c	claim.claimed	{"event_id":"evt_5b2bb807da0e40eeb85bd22645de3a6f","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_50e2eec720374bb49a1949aa79766a61","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.390Z","reason":"认领任务","refs":["task_50e2eec720374bb49a1949aa79766a61","clm_102cc14a56ae4608a3660b3d807815c0"]}	2026-12-22T10:34:25.391Z	2026-12-22T10:34:25.391Z	0	\N	\N
obx_752887f140d74167a3a5299a09f52423	submission.created	{"event_id":"evt_3f0e9de5f731480485949da03449d4b6","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_c8337f0f1540466cb41bf4bdc24a7448","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.400Z","reason":"docs: 补充落地约束（4 项目并发/多仓库/内网/数据优先）","refs":["task_50e2eec720374bb49a1949aa79766a61","clm_102cc14a56ae4608a3660b3d807815c0"]}	2026-12-22T10:34:25.402Z	2026-12-22T10:34:25.402Z	0	\N	\N
obx_18dd17e0d45b476da681a28e89591c3c	review.confirmed	{"event_id":"evt_4fd7a05416cd442eab91a4519b1de70d","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_563328d311c84724b345b2697e331043","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:25.412Z","reason":null,"refs":["sub_c8337f0f1540466cb41bf4bdc24a7448","task_50e2eec720374bb49a1949aa79766a61"]}	2026-12-22T10:34:25.413Z	2026-12-22T10:34:25.413Z	0	\N	\N
obx_1b06c9f7ce1a4fef8b36dd84c8903af4	claim.claimed	{"event_id":"evt_440c59c8c4194d4587878cdd0c596558","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_247ec58cb0244a80b4c61a94012d69bb","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.574Z","reason":"认领任务","refs":["task_247ec58cb0244a80b4c61a94012d69bb","clm_0fa7047d886049089c4cff7d2da7c0df"]}	2026-12-22T10:34:25.575Z	2026-12-22T10:34:25.575Z	0	\N	\N
obx_47ca4b7c71fb4dd6b3f62fc940744a30	submission.created	{"event_id":"evt_dbbe6a7894aa476bbe02dcf4f8d7e619","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_faffcd30cbbf4581a48ab0f8f5a87a42","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.596Z","reason":"docs: 修正定位（20 人团队/尽量不用第三方依赖/AI 辅助人兜底）","refs":["task_247ec58cb0244a80b4c61a94012d69bb","clm_0fa7047d886049089c4cff7d2da7c0df"]}	2026-12-22T10:34:25.600Z	2026-12-22T10:34:25.600Z	0	\N	\N
obx_d491f052c82c46c080b72f193473d57c	review.confirmed	{"event_id":"evt_31968c9fdb004179bd3deed0500a6ca6","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_1c9b0b6e8cc7447cb1678d8fa1d67b78","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:25.625Z","reason":null,"refs":["sub_faffcd30cbbf4581a48ab0f8f5a87a42","task_247ec58cb0244a80b4c61a94012d69bb"]}	2026-12-22T10:34:25.631Z	2026-12-22T10:34:25.631Z	0	\N	\N
obx_f5f03ec397c2434ea9e1185f6d0cd6f1	claim.claimed	{"event_id":"evt_d96fdad36f9f479e87589f95462536ad","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_c262dcbb69ec4f24a29dab6703b100e7","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.885Z","reason":"认领任务","refs":["task_c262dcbb69ec4f24a29dab6703b100e7","clm_e43f1ee19ccc4f5ab79f4ab1f4e9778c"]}	2026-12-22T10:34:25.888Z	2026-12-22T10:34:25.888Z	0	\N	\N
obx_d3059a31b3c14215adcbea6aae466aca	submission.created	{"event_id":"evt_b1e17f7e508a4d4db6f7332ee140a42c","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_e61b8270be15461189d075cce373436c","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:25.921Z","reason":"docs: 新增现状诊断与路线图（功能归类 + 问题清单 + Now/Next/Later）","refs":["task_c262dcbb69ec4f24a29dab6703b100e7","clm_e43f1ee19ccc4f5ab79f4ab1f4e9778c"]}	2026-12-22T10:34:25.937Z	2026-12-22T10:34:25.937Z	0	\N	\N
obx_47fc78f396064eb49af982eda330f386	review.confirmed	{"event_id":"evt_db66aed8f9d140fbb5a9ff2c08a14df1","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_5b0014affcb34ce4af7eb500b94d7148","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:25.955Z","reason":null,"refs":["sub_e61b8270be15461189d075cce373436c","task_c262dcbb69ec4f24a29dab6703b100e7"]}	2026-12-22T10:34:25.957Z	2026-12-22T10:34:25.957Z	0	\N	\N
obx_d2c391e982c4486a970fce4faee00b22	claim.claimed	{"event_id":"evt_b8aa520fcaac41d48fbea73ddcc1d0e1","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_e273d2db2ed5426a867393710c930e8d","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.075Z","reason":"认领任务","refs":["task_e273d2db2ed5426a867393710c930e8d","clm_4ef609ada924476e9cf45d42855e6db5"]}	2026-12-22T10:34:26.076Z	2026-12-22T10:34:26.076Z	0	\N	\N
obx_85db8df204154ccaa14ea2cc9594e30c	submission.created	{"event_id":"evt_263e61e697994023b64e14dbb8c03ffb","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_d9ab965a561947739cfb48fea0de7b48","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.086Z","reason":"docs: 新增模块划分与串联，记录三模块与五个串联机制","refs":["task_e273d2db2ed5426a867393710c930e8d","clm_4ef609ada924476e9cf45d42855e6db5"]}	2026-12-22T10:34:26.087Z	2026-12-22T10:34:26.087Z	0	\N	\N
obx_1bbc2b61bc41489d9085fe0c53c58624	review.confirmed	{"event_id":"evt_271d6890acb94c43805e223055611f83","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_2cb1ea304c7b47ef9d4870f21b394ecc","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:26.098Z","reason":null,"refs":["sub_d9ab965a561947739cfb48fea0de7b48","task_e273d2db2ed5426a867393710c930e8d"]}	2026-12-22T10:34:26.099Z	2026-12-22T10:34:26.099Z	0	\N	\N
obx_798a8af0204e4e02b31f1cb8176a9edf	claim.claimed	{"event_id":"evt_f34e6a8efa6f4f10bd0b457b224b594f","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_5131dc1fa7114f358920dc0c88aaf2eb","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.206Z","reason":"认领任务","refs":["task_5131dc1fa7114f358920dc0c88aaf2eb","clm_1880e5748f4a4826868566074b35e7e7"]}	2026-12-22T10:34:26.206Z	2026-12-22T10:34:26.206Z	0	\N	\N
obx_21b95b53756f4585a6860bd8c085a201	submission.created	{"event_id":"evt_2ae82aae6c094904a6da57a5ee235653","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_28d54c763c8a46eea553bc80addb310b","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.216Z","reason":"docs: 归档历史设计到 docs/bak，新增平台 9 能力模型","refs":["task_5131dc1fa7114f358920dc0c88aaf2eb","clm_1880e5748f4a4826868566074b35e7e7"]}	2026-12-22T10:34:26.217Z	2026-12-22T10:34:26.217Z	0	\N	\N
obx_d1eea0e3a9ed4b028daf26ca2d282b73	review.confirmed	{"event_id":"evt_177da0b1ddd44e76b3ed35b6aa21b195","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_70519d511d574283bfdb6b28e6262427","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:26.227Z","reason":null,"refs":["sub_28d54c763c8a46eea553bc80addb310b","task_5131dc1fa7114f358920dc0c88aaf2eb"]}	2026-12-22T10:34:26.229Z	2026-12-22T10:34:26.229Z	0	\N	\N
obx_d782cced10f848fc8bbc1bc02b5a5d7f	claim.claimed	{"event_id":"evt_9929787e17eb4fb59423368d8fd187bb","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_f9b6f46659ef40d3977cb0a0f3682a9b","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.350Z","reason":"认领任务","refs":["task_f9b6f46659ef40d3977cb0a0f3682a9b","clm_8b80075199084e8d9bb8ac3848dffa16"]}	2026-12-22T10:34:26.351Z	2026-12-22T10:34:26.351Z	0	\N	\N
obx_5b851ab0e0414f649803798823d13c02	submission.created	{"event_id":"evt_16f17f6576a74aabaf30326d38e0b654","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_eb36070e11e141faa69daa87083a9b7e","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.369Z","reason":"feat: 记忆分层扩展为 9 层，新增领域知识与项目经验层","refs":["task_f9b6f46659ef40d3977cb0a0f3682a9b","clm_8b80075199084e8d9bb8ac3848dffa16"]}	2026-12-22T10:34:26.372Z	2026-12-22T10:34:26.372Z	0	\N	\N
obx_e4c849128bf948d6a9fbf4cc5b4fd584	review.confirmed	{"event_id":"evt_6dfa2557793146fa8e31e4a44d010acc","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_8bcb1159e7224d1cbdfb628f31580c31","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:26.387Z","reason":null,"refs":["sub_eb36070e11e141faa69daa87083a9b7e","task_f9b6f46659ef40d3977cb0a0f3682a9b"]}	2026-12-22T10:34:26.390Z	2026-12-22T10:34:26.390Z	0	\N	\N
obx_575779cdae154277b9d101025e2f5a13	claim.claimed	{"event_id":"evt_38f9025bb7914e12b9ee8112f6f5221a","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_f22b543d65594d0c97705ec24eecfc3a","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.588Z","reason":"认领任务","refs":["task_f22b543d65594d0c97705ec24eecfc3a","clm_497073ceec074f3e86076e4d75fb8c79"]}	2026-12-22T10:34:26.589Z	2026-12-22T10:34:26.589Z	0	\N	\N
obx_daf50332b7334a0d8d1d1c5603a49dfa	submission.created	{"event_id":"evt_9b00218dae4244c69b4b5b7fa7cb18de","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_4b302a033fe946e28b6c0927b7acb3bc","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.620Z","reason":"docs: 定位改为适用于各类行业信息化，行业背景知识为一等资产","refs":["task_f22b543d65594d0c97705ec24eecfc3a","clm_497073ceec074f3e86076e4d75fb8c79"]}	2026-12-22T10:34:26.624Z	2026-12-22T10:34:26.624Z	0	\N	\N
obx_8d460c1a9a314ef99c544696396a3d97	review.confirmed	{"event_id":"evt_4c4a03d1612248dcbc494511e8a0bd42","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_c27cf870e1714aee97f69a8708072a99","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:26.649Z","reason":null,"refs":["sub_4b302a033fe946e28b6c0927b7acb3bc","task_f22b543d65594d0c97705ec24eecfc3a"]}	2026-12-22T10:34:26.654Z	2026-12-22T10:34:26.654Z	0	\N	\N
obx_d0595f5d8a304148bd3a92959f6c0a4f	claim.claimed	{"event_id":"evt_7313186d6a8f410fa8423ff6367c40dc","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_e2ffb71e9f7b41e9902b7b5326be41a5","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.875Z","reason":"认领任务","refs":["task_e2ffb71e9f7b41e9902b7b5326be41a5","clm_3975e9048c6c49fbbe628397c9667204"]}	2026-12-22T10:34:26.876Z	2026-12-22T10:34:26.876Z	0	\N	\N
obx_472ceb522f7a4841b175db11a7b96277	submission.created	{"event_id":"evt_5e8e82c02da14244af2d3803b736a40c","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_27fb845e2e6d44549f05acf4a9f42349","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:26.895Z","reason":"docs: 调整定位为小型团队自用全生命周期项目工作台","refs":["task_e2ffb71e9f7b41e9902b7b5326be41a5","clm_3975e9048c6c49fbbe628397c9667204"]}	2026-12-22T10:34:26.899Z	2026-12-22T10:34:26.899Z	0	\N	\N
obx_60c0fa23a8c14691844895912b4c7085	review.confirmed	{"event_id":"evt_f8c4927083f849d2989151dc812a7dc3","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_9bbb2598a33e49788d920c338eb954f6","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:26.918Z","reason":null,"refs":["sub_27fb845e2e6d44549f05acf4a9f42349","task_e2ffb71e9f7b41e9902b7b5326be41a5"]}	2026-12-22T10:34:26.921Z	2026-12-22T10:34:26.921Z	0	\N	\N
obx_a2fa74da61524fc28b2607742275facb	claim.claimed	{"event_id":"evt_988c2318db9049c0a7c44bb4b17d0a13","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_0a5e97bffc6f45c5bdc0f929bc201857","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.034Z","reason":"认领任务","refs":["task_0a5e97bffc6f45c5bdc0f929bc201857","clm_20ceef6a80b1481cb1e41493a3b7965b"]}	2026-12-22T10:34:27.035Z	2026-12-22T10:34:27.035Z	0	\N	\N
obx_d44a287917ff48b9859ebc673df5bcd3	submission.created	{"event_id":"evt_8513696840544f70bd68d49995d7a85c","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_62b4ddf5a7594b0d931046726989b30f","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.044Z","reason":"docs: 固化项目目标定位为多人协作、全程 AI 参与的全生命周期项目管理平台","refs":["task_0a5e97bffc6f45c5bdc0f929bc201857","clm_20ceef6a80b1481cb1e41493a3b7965b"]}	2026-12-22T10:34:27.046Z	2026-12-22T10:34:27.046Z	0	\N	\N
obx_0c977e586dc1499cafa58eea8d8999c5	review.confirmed	{"event_id":"evt_49c6c187fa8a4cccb530e1ca53886891","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_13abae4aa40a4560a2cd6a4706975c7a","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:27.056Z","reason":null,"refs":["sub_62b4ddf5a7594b0d931046726989b30f","task_0a5e97bffc6f45c5bdc0f929bc201857"]}	2026-12-22T10:34:27.058Z	2026-12-22T10:34:27.058Z	0	\N	\N
obx_8effe04e17064745b4b393273081404f	claim.claimed	{"event_id":"evt_366fe8ff55514d2a9796d60dddeeb1b7","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_5eaaf2e36338437ba5fb75d2d27ca83b","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.156Z","reason":"认领任务","refs":["task_5eaaf2e36338437ba5fb75d2d27ca83b","clm_6d9352e9f4f0454ebb91fc08fb3926a1"]}	2026-12-22T10:34:27.156Z	2026-12-22T10:34:27.156Z	0	\N	\N
obx_fc8e136fccc1461493cc1a4564c12866	submission.created	{"event_id":"evt_6a44bb3105e041bb87ee99a8a164b614","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_aed9b70250b04d1f82bc34e68638bbfe","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.165Z","reason":"feat: 完成 P12 跨项目负载按角色容量排序","refs":["task_5eaaf2e36338437ba5fb75d2d27ca83b","clm_6d9352e9f4f0454ebb91fc08fb3926a1"]}	2026-12-22T10:34:27.167Z	2026-12-22T10:34:27.167Z	0	\N	\N
obx_fcdf369e3f984282be9084555749c6ed	review.confirmed	{"event_id":"evt_0dadb147b37b4b559fa005a01b00662b","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_e15d2fd031cd4aa1ae7b1e36c0cb81f3","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:27.177Z","reason":null,"refs":["sub_aed9b70250b04d1f82bc34e68638bbfe","task_5eaaf2e36338437ba5fb75d2d27ca83b"]}	2026-12-22T10:34:27.179Z	2026-12-22T10:34:27.179Z	0	\N	\N
obx_82ce7819ab224e3abdf80d5d576c16c5	claim.claimed	{"event_id":"evt_0152d1aa1e84422e99d292b7bac9f63a","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_4443885233ae4c6abe21e20faf2597c8","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.282Z","reason":"认领任务","refs":["task_4443885233ae4c6abe21e20faf2597c8","clm_4eb7bb7f1b194164942a9ccb5c820926"]}	2026-12-22T10:34:27.282Z	2026-12-22T10:34:27.282Z	0	\N	\N
obx_f127f8fafcd749108432e57ba18f4df2	submission.created	{"event_id":"evt_b242962052984355a18ff2774eca60bf","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_00abbac080f0486e8b015b0797b76402","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.294Z","reason":"feat: 完成 P11 角色容量列与趋势周/月聚合","refs":["task_4443885233ae4c6abe21e20faf2597c8","clm_4eb7bb7f1b194164942a9ccb5c820926"]}	2026-12-22T10:34:27.296Z	2026-12-22T10:34:27.296Z	0	\N	\N
obx_8283d20732d749fbbbe7a7723abbf03d	review.confirmed	{"event_id":"evt_fc4ea62153ac491fbd1d868d6292998f","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_989943220a8347d3a42fbbdefb42f491","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:27.307Z","reason":null,"refs":["sub_00abbac080f0486e8b015b0797b76402","task_4443885233ae4c6abe21e20faf2597c8"]}	2026-12-22T10:34:27.309Z	2026-12-22T10:34:27.309Z	0	\N	\N
obx_48501f02932c4cb082efa09e48edad24	claim.claimed	{"event_id":"evt_3696133c8ad746c391d11c484c62cd1b","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_08fbd33d35724c98838d8363215b2196","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.419Z","reason":"认领任务","refs":["task_08fbd33d35724c98838d8363215b2196","clm_a8934f0309da415381f13da4179ad1db"]}	2026-12-22T10:34:27.420Z	2026-12-22T10:34:27.420Z	0	\N	\N
obx_e7891b9bca914c4c9846e031a77159f2	submission.created	{"event_id":"evt_cdd0ff97577c41d392ab6af709fca410","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_35b5785dafb742ca89484ba685f9c40b","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.432Z","reason":"feat: 完成 P10 趋势时区本地化与角色容量","refs":["task_08fbd33d35724c98838d8363215b2196","clm_a8934f0309da415381f13da4179ad1db"]}	2026-12-22T10:34:27.437Z	2026-12-22T10:34:27.437Z	0	\N	\N
obx_b7e2164a74ae4387afb1d75a5611ccc4	review.confirmed	{"event_id":"evt_abcc54f0fe39463586dea7c46b21d976","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_54663325a0c14e7e84eee5c90eafe5cd","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:27.450Z","reason":null,"refs":["sub_35b5785dafb742ca89484ba685f9c40b","task_08fbd33d35724c98838d8363215b2196"]}	2026-12-22T10:34:27.452Z	2026-12-22T10:34:27.452Z	0	\N	\N
obx_68ee049a6e1d42e1b67ca86b1b9061b6	claim.claimed	{"event_id":"evt_7fbb333786454e34a6182aee273ed447","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_c12193c60d9448efa1e93a1aa3f4580e","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.642Z","reason":"认领任务","refs":["task_c12193c60d9448efa1e93a1aa3f4580e","clm_4e24c41c15d641efa4caf531933daff7"]}	2026-12-22T10:34:27.642Z	2026-12-22T10:34:27.642Z	0	\N	\N
obx_0aa435cc2e8e4f2cbeb1bb480ac12c01	submission.created	{"event_id":"evt_278e807ba7c34d76926b8b3d4fdd20f1","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_23b497439c8046ab9adc5828b1d1bf96","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.664Z","reason":"feat: 完成 P9 跨项目负载总览","refs":["task_c12193c60d9448efa1e93a1aa3f4580e","clm_4e24c41c15d641efa4caf531933daff7"]}	2026-12-22T10:34:27.669Z	2026-12-22T10:34:27.669Z	0	\N	\N
obx_78f1e01726a2476b9861e3697eb43f1d	review.confirmed	{"event_id":"evt_b0e105d10f4444afa1ba0786a4a99e3e","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_63875dccba234027803c1e299379d3db","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:27.694Z","reason":null,"refs":["sub_23b497439c8046ab9adc5828b1d1bf96","task_c12193c60d9448efa1e93a1aa3f4580e"]}	2026-12-22T10:34:27.698Z	2026-12-22T10:34:27.698Z	0	\N	\N
obx_1aadb38665d14dacb8c96b86732b1bef	claim.claimed	{"event_id":"evt_70ce71d7be294610b28653595344013a","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_7af645c766644f42a1f916ad2e52fb8d","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.913Z","reason":"认领任务","refs":["task_7af645c766644f42a1f916ad2e52fb8d","clm_74ffa939d723400281c8547932ce3a1f"]}	2026-12-22T10:34:27.914Z	2026-12-22T10:34:27.914Z	0	\N	\N
obx_630835728e6c45d1a6647f94eb13674d	submission.created	{"event_id":"evt_b44b4373f04243998a93b095f4c9749b","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_e8ace905240f431a9ceaa7c3f7118f13","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:27.932Z","reason":"feat: 完成 P8 容量配置、负载趋势与指派分析","refs":["task_7af645c766644f42a1f916ad2e52fb8d","clm_74ffa939d723400281c8547932ce3a1f"]}	2026-12-22T10:34:27.935Z	2026-12-22T10:34:27.935Z	0	\N	\N
obx_4c0881eb450541c8ad11ac4e55c9bd3d	review.confirmed	{"event_id":"evt_fdfe86d2808a42198b225162f517223a","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_e7456ec8268548ea968a46c6440ea608","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:27.950Z","reason":null,"refs":["sub_e8ace905240f431a9ceaa7c3f7118f13","task_7af645c766644f42a1f916ad2e52fb8d"]}	2026-12-22T10:34:27.953Z	2026-12-22T10:34:27.953Z	0	\N	\N
obx_c69b9892768b4107a4e6390f41d87cbc	claim.claimed	{"event_id":"evt_24a0c5ef7d444ad0bc91933cb0834ecc","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_ff2b7b44daf94000b86d7c7b69654f07","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.057Z","reason":"认领任务","refs":["task_ff2b7b44daf94000b86d7c7b69654f07","clm_b5475ff8d82a4dc1a6046b64fe17e9e5"]}	2026-12-22T10:34:28.058Z	2026-12-22T10:34:28.058Z	0	\N	\N
obx_efab0858358e42e1b7a00fc745b4852b	submission.created	{"event_id":"evt_5b78224d9335470e8746b0f22adfc707","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_b89b865299f4404ca6f94dbe0c43ecc3","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.068Z","reason":"feat: 完成 P0-P7 产品表面、评审记忆、反馈闭环与任务指派","refs":["task_ff2b7b44daf94000b86d7c7b69654f07","clm_b5475ff8d82a4dc1a6046b64fe17e9e5"]}	2026-12-22T10:34:28.070Z	2026-12-22T10:34:28.070Z	0	\N	\N
obx_33595d15bbd240d48c96814ecf8d4f85	review.confirmed	{"event_id":"evt_36007f21c0db4596b77e9d1694179436","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_5456885dd1044e0c898021a3d2f3bec1","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:28.079Z","reason":null,"refs":["sub_b89b865299f4404ca6f94dbe0c43ecc3","task_ff2b7b44daf94000b86d7c7b69654f07"]}	2026-12-22T10:34:28.081Z	2026-12-22T10:34:28.081Z	0	\N	\N
obx_c5e0c94ef582403a9dc8aa137cf2abca	claim.claimed	{"event_id":"evt_69d80fba261f40749a4ba13a98ac4a7f","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_f0b4d3ad1cea468ea5adab8d59b61b26","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.189Z","reason":"认领任务","refs":["task_f0b4d3ad1cea468ea5adab8d59b61b26","clm_2c72b46921a94c42b8d71f6a40eaeacc"]}	2026-12-22T10:34:28.189Z	2026-12-22T10:34:28.189Z	0	\N	\N
obx_31ce0b17ffd547f7b3a34c1b73b040cb	submission.created	{"event_id":"evt_8d60208d08ab435b8a58e94ad1753efa","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_2d8a7604d91143c79b5b71e595f206f4","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.200Z","reason":"refactor: 分层记忆改为 registry 驱动","refs":["task_f0b4d3ad1cea468ea5adab8d59b61b26","clm_2c72b46921a94c42b8d71f6a40eaeacc"]}	2026-12-22T10:34:28.201Z	2026-12-22T10:34:28.201Z	0	\N	\N
obx_74eac4ad61094b6ebb46c6faacebf773	review.confirmed	{"event_id":"evt_ad51e8c9c9494552beb10df72ed6a38a","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_d946d94fc9c54a2c98b9f60516e441d6","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:28.212Z","reason":null,"refs":["sub_2d8a7604d91143c79b5b71e595f206f4","task_f0b4d3ad1cea468ea5adab8d59b61b26"]}	2026-12-22T10:34:28.214Z	2026-12-22T10:34:28.214Z	0	\N	\N
obx_1fd4826214ba4003bc9c3284a7def552	claim.claimed	{"event_id":"evt_2739969fe6a94188af5967b60f3d15c9","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_1bc2557a687b4ef48a740c62084b2af0","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.321Z","reason":"认领任务","refs":["task_1bc2557a687b4ef48a740c62084b2af0","clm_2895fe33afb24ababf531ecac52fff9f"]}	2026-12-22T10:34:28.321Z	2026-12-22T10:34:28.321Z	0	\N	\N
obx_c2a1123b85a741a6bc2c206d7355f077	submission.created	{"event_id":"evt_383398866452408891b84c11c1226967","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_21a3b7aab8204cf0bf60c8d69b742f86","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.330Z","reason":"docs: 建立分层公共记忆、Token 纪律与临时产物治理","refs":["task_1bc2557a687b4ef48a740c62084b2af0","clm_2895fe33afb24ababf531ecac52fff9f"]}	2026-12-22T10:34:28.332Z	2026-12-22T10:34:28.332Z	0	\N	\N
obx_4d8d7dbcabe744a8a18d2bb74355c060	review.confirmed	{"event_id":"evt_1cde1e5fde1547a1aca099a81a676bd0","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_6f61c931859447f8b9adaa950ae5694d","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:28.342Z","reason":null,"refs":["sub_21a3b7aab8204cf0bf60c8d69b742f86","task_1bc2557a687b4ef48a740c62084b2af0"]}	2026-12-22T10:34:28.344Z	2026-12-22T10:34:28.344Z	0	\N	\N
obx_803eb5c350eb4b75932c8eb23c8fc917	claim.claimed	{"event_id":"evt_4b54cb23a4954529b37e25fd236c4fd6","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_3e4a089f6075450fb23f1c51adf3a4b5","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.445Z","reason":"认领任务","refs":["task_3e4a089f6075450fb23f1c51adf3a4b5","clm_cceadf40978f48afa010f532f5862613"]}	2026-12-22T10:34:28.446Z	2026-12-22T10:34:28.446Z	0	\N	\N
obx_616b4b9e227742d7a9f4663a3daa208c	submission.created	{"event_id":"evt_40991c8db9fd4f65b9fedab3d8355784","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_f10dc0baea7444ea84c603c08ad634ac","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.455Z","reason":"需求类型、固定格式评估、判断点与按关注点拆解","refs":["task_3e4a089f6075450fb23f1c51adf3a4b5","clm_cceadf40978f48afa010f532f5862613"]}	2026-12-22T10:34:28.457Z	2026-12-22T10:34:28.457Z	0	\N	\N
obx_4952b980c84b4f02be78ddf88c3d664b	review.confirmed	{"event_id":"evt_a133860557c94c0e8c799ae081f548e5","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_ba6e85d6a1cb46e08970a4c6ebd59a67","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:28.468Z","reason":null,"refs":["sub_f10dc0baea7444ea84c603c08ad634ac","task_3e4a089f6075450fb23f1c51adf3a4b5"]}	2026-12-22T10:34:28.470Z	2026-12-22T10:34:28.470Z	0	\N	\N
obx_cb24274ece5f4d91a10fd16c0cbef1b7	claim.claimed	{"event_id":"evt_0ddcb147fb514e729ba68a609ffd8e68","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_387fcd1ffd1f4848ba4f40b84e852377","event_type":"claim.claimed","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.727Z","reason":"认领任务","refs":["task_387fcd1ffd1f4848ba4f40b84e852377","clm_0288c1fffc7e4b049d0381eaa6123e01"]}	2026-12-22T10:34:28.729Z	2026-12-22T10:34:28.729Z	0	\N	\N
obx_f3c6d0c1e6f24024a83695bb91c98fcd	submission.created	{"event_id":"evt_90e34171696e4656b149aa5424189b4e","project_id":"prj_self_superagentpluscloud","object_type":"submission","object_id":"sub_2b7d7ca1bb42430a82dbcc96eb9a10ab","event_type":"submission.created","actor":"act_self_dev","occurred_at":"2026-12-22T10:34:28.753Z","reason":"模块边界：任务声明允许路径，提交比对实际改动文件","refs":["task_387fcd1ffd1f4848ba4f40b84e852377","clm_0288c1fffc7e4b049d0381eaa6123e01"]}	2026-12-22T10:34:28.758Z	2026-12-22T10:34:28.758Z	0	\N	\N
obx_fd558683cd12456797415a0c55fd71c5	review.confirmed	{"event_id":"evt_19d029be55a14bc8bea5567bc6bea161","project_id":"prj_self_superagentpluscloud","object_type":"review","object_id":"rev_be29cab81f344260ab40edf61711c38f","event_type":"review.confirmed","actor":"act_self_reviewer","occurred_at":"2026-12-22T10:34:28.781Z","reason":null,"refs":["sub_2b7d7ca1bb42430a82dbcc96eb9a10ab","task_387fcd1ffd1f4848ba4f40b84e852377"]}	2026-12-22T10:34:28.786Z	2026-12-22T10:34:28.786Z	0	\N	\N
obx_881709a4deb24462b6b4a495f5b7d8e2	claim.expired	{"event_id":"evt_6f7315bb2fcd4b8aa6965536c8ef08df","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_dd4b1cd23a6e4f7f91d28663b8559996","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.348Z","reason":"lease_expired","refs":["clm_ef2ab6220d6246848416242b5a75014f"]}	2026-12-23T01:31:59.351Z	2026-12-23T01:31:59.351Z	0	\N	\N
obx_2332e737b6f3489da62ecb77950a4994	claim.expired	{"event_id":"evt_540aca40199444bc900167a868e2ddb6","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_0195fa9782134060aeadf6cdbdeb0797","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.351Z","reason":"lease_expired","refs":["clm_d56869257d824caa8eda5d120b8f6e6d"]}	2026-12-23T01:31:59.352Z	2026-12-23T01:31:59.352Z	0	\N	\N
obx_efb0476df78f499dbb8eefc6cd2de229	claim.expired	{"event_id":"evt_ad8adcd7b9d24a2ab6240631182cd3a4","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_ad7c4ac53cd54d8a9a3f1f83e153306a","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.352Z","reason":"lease_expired","refs":["clm_abf5841df9b94da29798bd8e3f78ed5c"]}	2026-12-23T01:31:59.352Z	2026-12-23T01:31:59.352Z	0	\N	\N
obx_ccc1e48bca73457dbfaa27d443b56a4e	claim.expired	{"event_id":"evt_c4c1a11c590840148bda90304df0dd17","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_c181e44a9d36428580e7a95a1c177d56","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.352Z","reason":"lease_expired","refs":["clm_8aa566fc44264e8d8a642c7a82299ab7"]}	2026-12-23T01:31:59.353Z	2026-12-23T01:31:59.353Z	0	\N	\N
obx_b2048af084684a98a6450b43ea641cdb	claim.expired	{"event_id":"evt_edf128ae8795445c8043a35e3ac4a158","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_50e2eec720374bb49a1949aa79766a61","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.353Z","reason":"lease_expired","refs":["clm_102cc14a56ae4608a3660b3d807815c0"]}	2026-12-23T01:31:59.353Z	2026-12-23T01:31:59.353Z	0	\N	\N
obx_5f38cebce6fe4522bfce6dcc45c4818d	claim.expired	{"event_id":"evt_f4e8d3e0fe7f4763bc022a54efa785fe","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_247ec58cb0244a80b4c61a94012d69bb","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.353Z","reason":"lease_expired","refs":["clm_0fa7047d886049089c4cff7d2da7c0df"]}	2026-12-23T01:31:59.353Z	2026-12-23T01:31:59.353Z	0	\N	\N
obx_4b835a845fd54260a2198359f236627c	claim.expired	{"event_id":"evt_cd125f703722422dae4f4b001d19bb3c","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_c262dcbb69ec4f24a29dab6703b100e7","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.353Z","reason":"lease_expired","refs":["clm_e43f1ee19ccc4f5ab79f4ab1f4e9778c"]}	2026-12-23T01:31:59.354Z	2026-12-23T01:31:59.354Z	0	\N	\N
obx_eaf31c839a5f47f19a9ae8dfd9dfc7e8	claim.expired	{"event_id":"evt_5838857486ac497b879cdd3f5816062d","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_e273d2db2ed5426a867393710c930e8d","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.354Z","reason":"lease_expired","refs":["clm_4ef609ada924476e9cf45d42855e6db5"]}	2026-12-23T01:31:59.354Z	2026-12-23T01:31:59.354Z	0	\N	\N
obx_0719131064004dbfa81e0bbc0a5a2b22	claim.expired	{"event_id":"evt_041df94041344756acc8b041813474a4","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_5131dc1fa7114f358920dc0c88aaf2eb","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.354Z","reason":"lease_expired","refs":["clm_1880e5748f4a4826868566074b35e7e7"]}	2026-12-23T01:31:59.354Z	2026-12-23T01:31:59.354Z	0	\N	\N
obx_b7b443cedcb5482ba4b5b4853e4b600d	claim.expired	{"event_id":"evt_b560101ced424704ba9ae839d73602b5","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_f9b6f46659ef40d3977cb0a0f3682a9b","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.354Z","reason":"lease_expired","refs":["clm_8b80075199084e8d9bb8ac3848dffa16"]}	2026-12-23T01:31:59.355Z	2026-12-23T01:31:59.355Z	0	\N	\N
obx_51eea79f4a5f421b9d103aeab93be878	claim.expired	{"event_id":"evt_4a469286b63d4752a1ba1f1104ed9438","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_f22b543d65594d0c97705ec24eecfc3a","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.355Z","reason":"lease_expired","refs":["clm_497073ceec074f3e86076e4d75fb8c79"]}	2026-12-23T01:31:59.355Z	2026-12-23T01:31:59.355Z	0	\N	\N
obx_594a96713dd344798456d1cacdb32dd5	claim.expired	{"event_id":"evt_1d229d5d1ae44bab9c077671680c1f7d","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_e2ffb71e9f7b41e9902b7b5326be41a5","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.355Z","reason":"lease_expired","refs":["clm_3975e9048c6c49fbbe628397c9667204"]}	2026-12-23T01:31:59.355Z	2026-12-23T01:31:59.355Z	0	\N	\N
obx_40b2e40293ea47cf9555a85b99474e05	claim.expired	{"event_id":"evt_32984d395a654225af38b96aea4423cc","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_0a5e97bffc6f45c5bdc0f929bc201857","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.355Z","reason":"lease_expired","refs":["clm_20ceef6a80b1481cb1e41493a3b7965b"]}	2026-12-23T01:31:59.356Z	2026-12-23T01:31:59.356Z	0	\N	\N
obx_7accdb4199614c6dbdecdb2c7c894166	claim.expired	{"event_id":"evt_505f1ecfd3a14185b83b98a30d337fe4","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_5eaaf2e36338437ba5fb75d2d27ca83b","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.356Z","reason":"lease_expired","refs":["clm_6d9352e9f4f0454ebb91fc08fb3926a1"]}	2026-12-23T01:31:59.356Z	2026-12-23T01:31:59.356Z	0	\N	\N
obx_4c8b6cc5ee6b4e4eb9e7dc3a348a39e8	claim.expired	{"event_id":"evt_a68bad0abd614c69abd1989350acd825","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_4443885233ae4c6abe21e20faf2597c8","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.356Z","reason":"lease_expired","refs":["clm_4eb7bb7f1b194164942a9ccb5c820926"]}	2026-12-23T01:31:59.356Z	2026-12-23T01:31:59.356Z	0	\N	\N
obx_2a6ec0bdf136482aa6f547f6b56ba2a0	claim.expired	{"event_id":"evt_210a6fa97a544338ab2f16ca21782047","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_08fbd33d35724c98838d8363215b2196","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.356Z","reason":"lease_expired","refs":["clm_a8934f0309da415381f13da4179ad1db"]}	2026-12-23T01:31:59.356Z	2026-12-23T01:31:59.356Z	0	\N	\N
obx_e9b4aef7d1e040a393feeaf595aa032b	claim.expired	{"event_id":"evt_ce4d9e52976e455eac669d41649c68c4","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_c12193c60d9448efa1e93a1aa3f4580e","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.356Z","reason":"lease_expired","refs":["clm_4e24c41c15d641efa4caf531933daff7"]}	2026-12-23T01:31:59.357Z	2026-12-23T01:31:59.357Z	0	\N	\N
obx_70431b8176be41f995e7a4cf7ec1429a	claim.expired	{"event_id":"evt_c2727f8750a84db18be59d61a7d994d1","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_7af645c766644f42a1f916ad2e52fb8d","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.357Z","reason":"lease_expired","refs":["clm_74ffa939d723400281c8547932ce3a1f"]}	2026-12-23T01:31:59.357Z	2026-12-23T01:31:59.357Z	0	\N	\N
obx_10203c928d8e496ca78d2440eda506e1	claim.expired	{"event_id":"evt_2f07af23810a425198bc67dc5b2b8ce9","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_ff2b7b44daf94000b86d7c7b69654f07","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.357Z","reason":"lease_expired","refs":["clm_b5475ff8d82a4dc1a6046b64fe17e9e5"]}	2026-12-23T01:31:59.357Z	2026-12-23T01:31:59.357Z	0	\N	\N
obx_c1fa29f13a414d6da5a1f8aa7394b5da	claim.expired	{"event_id":"evt_c7ffe36b705d416d92714aa5aeb12554","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_f0b4d3ad1cea468ea5adab8d59b61b26","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.357Z","reason":"lease_expired","refs":["clm_2c72b46921a94c42b8d71f6a40eaeacc"]}	2026-12-23T01:31:59.358Z	2026-12-23T01:31:59.358Z	0	\N	\N
obx_018397cbdf7d4f918ae4bfecee2bd503	claim.expired	{"event_id":"evt_5840852d7ed44c80bf24e2630c16d539","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_1bc2557a687b4ef48a740c62084b2af0","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.358Z","reason":"lease_expired","refs":["clm_2895fe33afb24ababf531ecac52fff9f"]}	2026-12-23T01:31:59.358Z	2026-12-23T01:31:59.358Z	0	\N	\N
obx_f191df8076ff4612bdf6a912ba3df5d9	claim.expired	{"event_id":"evt_28189d42fe3e4b93881e255a1aa8de11","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_3e4a089f6075450fb23f1c51adf3a4b5","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.358Z","reason":"lease_expired","refs":["clm_cceadf40978f48afa010f532f5862613"]}	2026-12-23T01:31:59.358Z	2026-12-23T01:31:59.358Z	0	\N	\N
obx_11bfb80ccd5f4c9abb132f0bc7fd9383	claim.expired	{"event_id":"evt_4e85dae9ab4f44849c1ec233ff3443bc","project_id":"prj_self_superagentpluscloud","object_type":"task","object_id":"task_387fcd1ffd1f4848ba4f40b84e852377","event_type":"claim.expired","actor":"act_self_dev","occurred_at":"2026-12-23T01:31:59.358Z","reason":"lease_expired","refs":["clm_0288c1fffc7e4b049d0381eaa6123e01"]}	2026-12-23T01:31:59.359Z	2026-12-23T01:31:59.359Z	0	\N	\N
obx_fbf471f3eaf64912b874a73b4ce48510	decision.confirmed	{"event_id":"evt_d3c282c2d21c4425a6a2b59bce1d1713","project_id":"prj_1a36171822df45cd845e51349a3802e1","object_type":"decision","object_id":"dec_0ff97add70704e788381c20833f74662","event_type":"decision.confirmed","actor":"admin","occurred_at":"2026-12-23T11:57:55.208Z","reason":"1","refs":["req_c2026f9485b24d50a85cc50f3b65d098"]}	2026-12-23T11:57:55.241Z	2026-12-23T11:57:55.241Z	0	\N	\N
obx_91f4a3147f6c424c9c905088427d0592	decision.confirmed	{"event_id":"evt_1461b24f64634ebdbe3d72127a5e27e2","project_id":"prj_1a36171822df45cd845e51349a3802e1","object_type":"decision","object_id":"dec_d969a2fdf57c4e71adbd610e4db14374","event_type":"decision.confirmed","actor":"admin","occurred_at":"2026-12-23T11:57:57.843Z","reason":"1","refs":["req_452ff783b25043a5b5fca7551613a2a1"]}	2026-12-23T11:57:57.879Z	2026-12-23T11:57:57.879Z	0	\N	\N
obx_00bf4d2edbad4d3291e3d4bfc60922f8	decision.confirmed	{"event_id":"evt_b547ced005cf44f8801e7308da1a0ff1","project_id":"prj_1a36171822df45cd845e51349a3802e1","object_type":"decision","object_id":"dec_ce6a090166354335ad2545ba96e9d0dc","event_type":"decision.confirmed","actor":"admin","occurred_at":"2026-12-23T11:58:00.095Z","reason":"1","refs":["req_fb74004973e944c08f0fce00205db70f"]}	2026-12-23T11:58:00.126Z	2026-12-23T11:58:00.126Z	0	\N	\N
\.


--
-- Data for Name: outbox_subscriptions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.outbox_subscriptions (subscription_id, url, topics, secret, created_at, disabled_at) FROM stdin;
\.


--
-- Data for Name: project_data_endpoints; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.project_data_endpoints (endpoint_id, source_id, project_id, name, method, path, summary, param_schema, result_hint, enabled, created_at) FROM stdin;
dep_28cdf8849cab41a6af34b137f393906d	dsrc_ca80045c7db542debe46db922fd5f262	prj_1a36171822df45cd845e51349a3802e1	skby2_health	GET	/api/skby/health	服务与数据库连通性	{}	返回 status/db，不用登录	t	2026-12-24T06:47:09.577Z
dep_e272371a57a34741b47d956ead64e802	dsrc_ca80045c7db542debe46db922fd5f262	prj_1a36171822df45cd845e51349a3802e1	skby2_events	GET	/api/skby/events	已确认的场次列表	{"limit":{"type":"integer","description":"条数，默认 20"}}	返回场次记录（需登录 token）	t	2026-12-24T06:47:09.600Z
dep_d72e2ed4ea704dccafaa8dca2e67143d	dsrc_ca80045c7db542debe46db922fd5f262	prj_1a36171822df45cd845e51349a3802e1	skby2_fetch_events	POST	/api/skby/calc_unit/{unitcd}/fetch-events	按计算单元筛选降雨场次（只筛不写库）	{"min_total_rain":{"type":"number","description":"场次累计雨量下限，默认 10"},"btm":{"type":"string","description":"起算时间 YYYYMMDD"},"etm":{"type":"string","description":"终止时间 YYYYMMDD"},"unitcd":{"type":"string","description":"计算单元编码（CALC_UNIT_B.UNITCD）"},"min_hours":{"type":"number","description":"场次最短时长，默认 6"}}	返回 events 列表（需登录 token）	t	2026-12-24T06:47:09.613Z
\.


--
-- Data for Name: project_data_sources; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.project_data_sources (source_id, project_id, name, kind, base_url, auth_mode, auth_config, description, enabled, created_by, created_at, updated_at) FROM stdin;
dsrc_ca80045c7db542debe46db922fd5f262	prj_1a36171822df45cd845e51349a3802e1	SKBY2 后端	http	http://127.0.0.1:18888	bearer	{}	时空变源 server-py（容器 18888）。降雨场次走它内部代理 precip-py；需要登录 skby2 后把会话 token 填进来。	t	\N	2026-12-24T06:46:51.418Z	2026-12-24T06:46:51.418Z
dsrc_39d4972310504d9da86fd3aa1ebb25f5	prj_1a36171822df45cd845e51349a3802e1	SKBY2 业务库	sqlite	D:\\TzxProject\\Dats\\SKBY\\data\\skby2.db	none	{"path":"D:\\\\TzxProject\\\\Dats\\\\SKBY\\\\data\\\\skby2.db"}	时空变源业务库（SQLite）。场次/情景/单元记录都在这里，MCP 直连只读。	t	\N	2026-12-24T07:14:12.552Z	2026-12-24T07:14:12.552Z
dsrc_430376ea8f734d3cb3f45b76b1fb86f7	prj_1a36171822df45cd845e51349a3802e1	雨水情库（只读）	sqlserver	sqlserver	none	{"host":"192.168.0.172","port":1433,"user":"sa","password":"3edc9ijn~"}	各省雨水情数据库。只读账号接入，禁止删改。	t	\N	2026-12-24T08:47:56.567Z	2026-12-24T08:47:56.567Z
\.


--
-- Data for Name: project_initiations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.project_initiations (initiation_id, project_id, background, goals, non_goals, stakeholders, scope_summary, constraints, success_criteria, domain_notes, status, source_refs, created_at, created_by, updated_at, confirmed_at, confirmed_by) FROM stdin;
ini_16b7b44a8351456d875fd948099fbe5c	prj_self_superagentpluscloud	团队做行业信息化，代码交给 AI，人要把时间花在“软件做成什么样”上。	["把项目全过程和领域知识留下来，不随人走","AI 全程辅助但人决策、人担责","支持约 20 人团队、4 个项目并发、一个项目多个 Git 仓库"]	["实时协同编辑","代码托管","IM/会议","CI/CD"]	["项目负责人","3–5 产品","10 开发","测试运维（开发兼任）"]	\N	["内网机器","尽量不用第三方依赖","行业数据不外传"]	["4 个项目同时跑得动","离职交接能在平台内完成","跨省复制有可复用清单"]	行业信息化通用；行业背景知识是一等资产，没有它只会退化成增删查改。	confirmed	["self-dev-history"]	2026-12-22T10:47:23.378Z	act_self_owner	2026-12-22T10:47:23.378Z	2026-12-22T10:47:23.378Z	act_self_owner
\.


--
-- Data for Name: project_members; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.project_members (project_id, actor_id, roles, added_at) FROM stdin;
prj_1a36171822df45cd845e51349a3802e1	act_841947fa40ed46809e04cbfd4763bf8c	["owner","direction"]	2026-12-23T09:51:17.689Z
prj_1a36171822df45cd845e51349a3802e1	act_e7ba4baf9b5f484c92ae64b3f294938f	["owner"]	2026-12-23T10:19:05.331Z
prj_1a36171822df45cd845e51349a3802e1	act_599e718286f04a5e8ba99a98f7e451a4	["owner"]	2026-12-23T10:19:05.361Z
prj_1a36171822df45cd845e51349a3802e1	act_101a8394cfdf434a9d60b0f1592ff834	["owner"]	2026-12-23T10:19:30.676Z
\.


--
-- Data for Name: project_memory_policy; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.project_memory_policy (project_id, layer_id, retention, archive_after_days, keep_count, note, updated_by, updated_at) FROM stdin;
\.


--
-- Data for Name: project_repositories; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.project_repositories (repository_id, project_id, name, url, provider, default_branch, status, created_by, created_at, archived_at, local_path, last_head, last_branch, last_synced_at, tracked_file_count, tree_digest) FROM stdin;
repo_4995e4ee14434cdf916a4524eb760ad2	prj_cbc7f98fa1aa4512940854c7c8056e9a	superagentplus	file://D:/dev/SuperAgentPlusCloud	other	master	active	演示	2026-11-19T09:52:52.446Z	\N	D:/dev/SuperAgentPlusCloud	d3a9cb1db3d5010c002e31bd39e8cdcda2bc7e8f	master	2026-11-19T09:52:54.305Z	\N	\N
repo_b2b48ad72a394838b5ff1254ab1938e6	prj_1a36171822df45cd845e51349a3802e1	skby2	git@192.168.0.60:TzxHydro/skby2.git	other	master	active	\N	2026-12-22T11:54:14.683Z	\N	D:\\work\\skby2	48c159f291b391f8bd6128139228f2714cecfb1a	master	2026-12-22T11:54:17.961Z	\N	\N
\.


--
-- Data for Name: project_role_capacities; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.project_role_capacities (project_id, role, capacity, updated_at) FROM stdin;
\.


--
-- Data for Name: projects; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.projects (project_id, name, purpose, scope_summary, status, policy_ref, review_sla_hours, assignment_sla_hours, workload_capacity, created_at, created_by) FROM stdin;
prj_cbc7f98fa1aa4512940854c7c8056e9a	SuperAgentPlusCloud（演示）	把项目当前有效的决定与影响范围保留下来，让约定变化可追踪。	中心服务、客户端与面板；一期 SQLite。	active	\N	\N	\N	\N	2026-11-19T07:03:34.506Z	演示
prj_self_superagentpluscloud	SuperAgentPlusCloud	面向约 20 人团队的自用全生命周期项目工作台：项目管理 + 开发协同 + 多层记忆，AI 辅助、人决策人担责。	Center（HTTP + SQLite）/ Client（CLI）/ Web（Vue 3）/ MCP（mcp-center）/ 9 层记忆架构	active	\N	\N	\N	\N	2026-12-22T10:31:30.427Z	self-seed
prj_1a36171822df45cd845e51349a3802e1	SKBY2（测试项目）	时空变源水文模型平台（沙箱模型）的 Web 计算平台：管理 WATA/NODE/RIVL 全汛期水文地理数据，提供可视化分析、模型参数管理与计算调度。	server-py（FastAPI）+ precip-py + www（Vue3+Mapbox）+ skby-cpp 模型；内网部署。	active	\N	\N	\N	\N	2026-12-22T11:54:14.666Z	skby2-import
\.


--
-- Data for Name: question_comments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.question_comments (comment_id, question_id, author, text, created_at) FROM stdin;
qcm_1d79e29437754b468a3e0ce7e17b7e4c	qst_26ceae1068ac4cdd96b2cc6a24e110df	bob	先做雨量，其他看着来	2026-12-01T11:31:08.935Z
\.


--
-- Data for Name: questions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.questions (question_id, project_id, text, status, raised_in, participants, asked_by, answer, answered_by, answered_at, drop_reason, created_at, updated_at) FROM stdin;
qst_d3448daf63d5421390beb2dba1e51b45	prj_cbc7f98fa1aa4512940854c7c8056e9a	历史数据导出是否保留同步接口？	open	\N	[]	验收	\N	\N	\N	\N	2026-12-01T06:49:03.884Z	2026-12-01T06:49:03.884Z
qst_26ceae1068ac4cdd96b2cc6a24e110df	prj_cbc7f98fa1aa4512940854c7c8056e9a	预警要不要通用化？	open	meeting	["alice","bob"]	\N	\N	\N	\N	\N	2026-12-01T11:31:08.899Z	2026-12-01T11:31:08.935Z
\.


--
-- Data for Name: releases; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.releases (release_id, project_id, version, title, status, release_notes, environments, changed_files, related_task_ids, artifact_refs, released_at, released_by, rolled_back_at, rollback_reason, created_at, updated_at) FROM stdin;
rel_1690f0dd97e849febf7e387cd8268eeb	prj_self_superagentpluscloud	0.1.0	P0–P7：核心链路与面板成型	released	\N	["内网"]	["center/","web/","docs/"]	[]	[]	2026-12-22T10:47:23.454Z	act_self_dev	\N	\N	2026-12-22T10:47:23.435Z	2026-12-22T10:47:23.454Z
rel_c5ae363489124128801276ef5ab1a483	prj_self_superagentpluscloud	0.2.0	P8–P12：容量、趋势、跨项目负载	released	\N	["内网"]	["center/","web/","docs/"]	[]	[]	2026-12-22T10:47:23.513Z	act_self_dev	\N	\N	2026-12-22T10:47:23.474Z	2026-12-22T10:47:23.513Z
rel_0fe7950fd9eb482d906a62825e758f43	prj_self_superagentpluscloud	0.3.0	P13–P15：概念简化与全生命周期补齐	planned	\N	["内网"]	["center/","web/","docs/"]	[]	[]	\N	\N	\N	\N	2026-12-22T10:47:23.549Z	2026-12-22T10:47:23.549Z
\.


--
-- Data for Name: requirements; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.requirements (requirement_id, project_id, author, source_ref, raw_text, kind, attachments, claimed_level, claimed_reason, related_item_ids, status, final_level, created_at) FROM stdin;
req_9ef67e6ca2594673b370aec02df492e6	prj_cbc7f98fa1aa4512940854c7c8056e9a	演示	\N	把页面与接口迁移到 /sap-cloud/*，旧路径重定向。	other	[]	L2	\N	[]	accepted	L1	2026-11-19T07:03:34.771Z
req_645c5e46d3d945ae85034285e8df8ce8	prj_cbc7f98fa1aa4512940854c7c8056e9a	演示	\N	面板围绕主干、判断、执行与影响重构，而不是 CRUD 表格。	other	[]	L2	\N	[]	submitted	\N	2026-11-19T07:03:34.798Z
req_12f632a4339a4d1899c93102614343fb	prj_cbc7f98fa1aa4512940854c7c8056e9a	演示	\N	未来支持 PostgreSQL，保持 SQLite 可用。	other	[]	L1	\N	[]	submitted	\N	2026-11-19T07:03:34.824Z
req_c1224e7157924af3a599be112ff81885	prj_cbc7f98fa1aa4512940854c7c8056e9a	验收	\N	预警系统要能覆盖多类灾害	direction	[]	\N	\N	[]	submitted	\N	2026-12-01T11:31:08.975Z
req_3008bed803c945f8a8d37f3f8b27acf7	prj_cbc7f98fa1aa4512940854c7c8056e9a	验收	\N	方向性测试	direction	[]	\N	\N	[]	submitted	\N	2026-12-01T11:31:15.904Z
req_7e7aa6cec48f47349aee9ed0764fb23e	prj_cbc7f98fa1aa4512940854c7c8056e9a	验收	\N	预警要覆盖多类灾害	direction	[]	\N	\N	[]	accepted	L1	2026-12-01T11:31:23.653Z
req_fdc99e657999480189e955fddb31f354	prj_self_superagentpluscloud	act_self_owner	self-dev-history	立项：明确 20 人团队、4 项目并发、多仓库、内网自用	change	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:14.434Z
req_146700d9ab7a4627ace3389374a67ed0	prj_self_superagentpluscloud	act_self_owner	self-dev-history	需求：需求类型从 6 种简化到 3 种，评估字段改为可选	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:24.495Z
req_5d2b9f4b0e7b4df9a4258fa1012151ed	prj_self_superagentpluscloud	act_self_owner	self-dev-history	设计：平台三模块划分与 9 能力模型	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:24.975Z
req_094f96a44f15409f9a2f94cba95b354f	prj_self_superagentpluscloud	act_self_owner	self-dev-history	开发：记忆分层从 7 层扩展到 9 层，新增领域知识与项目经验	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:25.145Z
req_98fb052746294fc4834c7495d9c0c478	prj_self_superagentpluscloud	act_self_owner	self-dev-history	验收：全量测试、e2e、web build、memory check 全绿	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:25.280Z
req_463bf1f66a404c71a57936c0a024e692	prj_self_superagentpluscloud	act_self_owner	self-dev-history	发布：Docker 多阶段构建，内网单容器部署	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:25.422Z
req_8d6536a331c449ccb02c9377ab3c960f	prj_self_superagentpluscloud	act_self_owner	self-dev-history	运维：多仓库关联与工作负载口径按承接需求数	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:25.651Z
req_0bbbe254343e4acba7b1417d1866c758	prj_self_superagentpluscloud	act_self_owner	self-dev-history	复盘：本项目开发过程作为样例数据落库，页面可见	change	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:25.970Z
req_3cd121c967c9488699c435085d963371	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P0 产品表面：Today/Inbox/搜索/Quick Change	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:26.107Z
req_05c92755900148908c5eeb663a070a6a	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P1 评审与记忆：Review Workspace + Memory Panel	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:26.238Z
req_f9b1ec3ca4804878ab2c34d4d0caccf7	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P2 评审列表与跨项目聚合	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:26.400Z
req_ec3399cf2da24f77bd0edb84e9dcd9de	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P3 运营化：项目 SLA、全局评审、Agent 控制台	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:26.672Z
req_ff9dae14373b4df0920fddb96795b4d4	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P4 团队与部署：成员角色、Docker 部署	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:26.937Z
req_236e36921c0541efb248c9f8ba3aefae	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P5 反馈闭环：提交/收集/分诊/转需求	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:27.067Z
req_ac51539b97874ab0aff035d87679a447	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P6 任务指派：负责人、批量指派、归因建议	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:27.187Z
req_d960035acb794a4899de1e636255648c	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P7 工作负载：负载视图、指派 SLA、批量改派	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:27.318Z
req_e79ae3b43926458c9da8a8d8421a82c1	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P8 容量与趋势：项目容量、7/14/30/90 天趋势、指派分析	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:27.460Z
req_5cd620b818d24838ac3b3550db5180ed	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P9 跨项目负载总览	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:27.716Z
req_04f5161c242f452a94683b1cf8275df6	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P10 趋势时区本地化与角色容量	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:27.962Z
req_92e07962445a49b698cf64b12196e824	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P11 角色容量列与趋势周/月聚合	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:28.090Z
req_0d4ca59c71454f01afe8928b11150a07	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P12 跨项目负载按角色容量排序	improvement	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:28.223Z
req_0cc2148b2c1447d59c8a854bec2c6ac7	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P13 概念简化：需求类型 3 种、评估可选、判断点按需	change	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:28.352Z
req_104fc2e1e9b84c12a1d65014578ef8ab	prj_self_superagentpluscloud	act_self_owner	self-dev-history	P14 主干降级为可选来源，本项目历史作为样例数据	change	[]	\N	\N	[]	assessed	\N	2026-12-22T10:34:28.504Z
req_c2026f9485b24d50a85cc50f3b65d098	prj_1a36171822df45cd845e51349a3802e1	\N	\N	外来者提需求	issue	[]	\N	\N	[]	rejected	\N	2026-12-23T03:08:20.952Z
req_452ff783b25043a5b5fca7551613a2a1	prj_1a36171822df45cd845e51349a3802e1	\N	\N	拉进项目后提需求	issue	[]	\N	\N	[]	rejected	\N	2026-12-23T03:08:20.994Z
req_fb74004973e944c08f0fce00205db70f	prj_1a36171822df45cd845e51349a3802e1	\N	\N	拉进项目后提需求	issue	[]	\N	\N	[]	rejected	\N	2026-12-23T03:08:51.183Z
req_941ca4d23e6e4bf98a84bfefe28b2bef	prj_1a36171822df45cd845e51349a3802e1	\N	\N	整理数据目录文件结构	issue	[]	\N	\N	[]	submitted	\N	2026-12-23T10:25:48.972Z
req_cf274659eb6845c996a98acb98c8f7db	prj_1a36171822df45cd845e51349a3802e1	\N	\N	不理解时空变源这个模型 希望能够有个文档详细说名一下	issue	[]	\N	\N	[]	submitted	\N	2026-12-23T10:29:54.377Z
\.


--
-- Data for Name: reviews; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.reviews (review_id, submission_id, reviewer_id, conclusion, criterion_results, reason, self_review, reviewed_at, created_at, reviewer_actor_type) FROM stdin;
rev_b7ab1b313a264f6a870a7a38a3574095	sub_92cab1653f86405eaac692b5bc922f28	演示评审者	reject	[{"criterion":"新前缀下深链刷新可用","result":"未通过","evidence":"刷新返回 404"}]	未满足“新前缀下深链刷新可用”。	f	2026-11-19T07:03:35.024Z	2026-11-19T07:03:35.024Z	legacy
rev_4de684bc10a5471b82a18ff320af320d	sub_9eab7438fc8e45bf8f3d577f1f647917	演示评审者	confirm	[{"criterion":"新前缀下深链刷新可用","result":"通过","evidence":"URL 契约测试"},{"criterion":"旧根路径返回 308 或迁移提示","result":"通过","evidence":"URL 契约测试"}]	两条完成条件均已满足。	f	2026-11-19T07:03:35.086Z	2026-11-19T07:03:35.086Z	legacy
rev_6f4e45082dae4879b299513d9e585205	sub_a554dc69fc6143c3bd7df99109bb6e0b	验收评审	confirm	[{"criterion":"命令跑通","result":"pass","evidence":"t","ran":null},{"criterion":"文档已更新","result":"pass","evidence":"t","ran":null}]	\N	f	2026-12-01T08:26:02.232Z	2026-12-01T08:26:02.232Z	legacy
rev_76df786134494ce29cf0d5b33f6c26ed	sub_941d71fcad494aa7873617092b707e23	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:24.955Z	2026-12-22T10:34:24.955Z	\N
rev_d5eba74984d2448c8aaa88872aee8597	sub_78b1f33a73cc4ca79e0b3047a6d08f32	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:25.136Z	2026-12-22T10:34:25.136Z	\N
rev_d71d9624d4e14a94ab135ee3bba05195	sub_9b5a485275474ded8aac4478d590a424	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:25.268Z	2026-12-22T10:34:25.268Z	\N
rev_563328d311c84724b345b2697e331043	sub_c8337f0f1540466cb41bf4bdc24a7448	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:25.412Z	2026-12-22T10:34:25.412Z	\N
rev_1c9b0b6e8cc7447cb1678d8fa1d67b78	sub_faffcd30cbbf4581a48ab0f8f5a87a42	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:25.625Z	2026-12-22T10:34:25.625Z	\N
rev_5b0014affcb34ce4af7eb500b94d7148	sub_e61b8270be15461189d075cce373436c	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:25.955Z	2026-12-22T10:34:25.955Z	\N
rev_2cb1ea304c7b47ef9d4870f21b394ecc	sub_d9ab965a561947739cfb48fea0de7b48	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:26.098Z	2026-12-22T10:34:26.098Z	\N
rev_70519d511d574283bfdb6b28e6262427	sub_28d54c763c8a46eea553bc80addb310b	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:26.227Z	2026-12-22T10:34:26.227Z	\N
rev_8bcb1159e7224d1cbdfb628f31580c31	sub_eb36070e11e141faa69daa87083a9b7e	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:26.387Z	2026-12-22T10:34:26.387Z	\N
rev_c27cf870e1714aee97f69a8708072a99	sub_4b302a033fe946e28b6c0927b7acb3bc	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:26.649Z	2026-12-22T10:34:26.649Z	\N
rev_9bbb2598a33e49788d920c338eb954f6	sub_27fb845e2e6d44549f05acf4a9f42349	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:26.918Z	2026-12-22T10:34:26.918Z	\N
rev_13abae4aa40a4560a2cd6a4706975c7a	sub_62b4ddf5a7594b0d931046726989b30f	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:27.056Z	2026-12-22T10:34:27.056Z	\N
rev_e15d2fd031cd4aa1ae7b1e36c0cb81f3	sub_aed9b70250b04d1f82bc34e68638bbfe	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:27.177Z	2026-12-22T10:34:27.177Z	\N
rev_989943220a8347d3a42fbbdefb42f491	sub_00abbac080f0486e8b015b0797b76402	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:27.307Z	2026-12-22T10:34:27.307Z	\N
rev_54663325a0c14e7e84eee5c90eafe5cd	sub_35b5785dafb742ca89484ba685f9c40b	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:27.450Z	2026-12-22T10:34:27.450Z	\N
rev_63875dccba234027803c1e299379d3db	sub_23b497439c8046ab9adc5828b1d1bf96	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:27.694Z	2026-12-22T10:34:27.694Z	\N
rev_e7456ec8268548ea968a46c6440ea608	sub_e8ace905240f431a9ceaa7c3f7118f13	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:27.950Z	2026-12-22T10:34:27.950Z	\N
rev_5456885dd1044e0c898021a3d2f3bec1	sub_b89b865299f4404ca6f94dbe0c43ecc3	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:28.079Z	2026-12-22T10:34:28.079Z	\N
rev_d946d94fc9c54a2c98b9f60516e441d6	sub_2d8a7604d91143c79b5b71e595f206f4	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:28.212Z	2026-12-22T10:34:28.212Z	\N
rev_6f61c931859447f8b9adaa950ae5694d	sub_21a3b7aab8204cf0bf60c8d69b742f86	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:28.342Z	2026-12-22T10:34:28.342Z	\N
rev_ba6e85d6a1cb46e08970a4c6ebd59a67	sub_f10dc0baea7444ea84c603c08ad634ac	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:28.468Z	2026-12-22T10:34:28.468Z	\N
rev_be29cab81f344260ab40edf61711c38f	sub_2b7d7ca1bb42430a82dbcc96eb9a10ab	act_self_reviewer	confirm	[{"criterion":"实现并验证","result":"pass","evidence":"","ran":null}]	\N	f	2026-12-22T10:34:28.781Z	2026-12-22T10:34:28.781Z	\N
\.


--
-- Data for Name: settings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.settings (setting_key, value, updated_by, updated_at) FROM stdin;
llm.base_url	"https://api.longcat.chat/openai/v1"	bootstrap	2026-12-24T08:31:54.245Z
llm.api_key	"ak_28N34b3WQ4M36Qn3Mi4yz1BB9v08q"	bootstrap	2026-12-24T08:31:54.253Z
llm.model	"LongCat-2.5"	bootstrap	2026-12-24T08:31:54.261Z
llm.timeout_ms	45000	ui	2026-12-24T08:32:19.959Z
security.auth_mode	"optional"	bootstrap	2026-12-24T08:31:54.275Z
security.role_enforcement	"on"	ui	2026-12-24T08:32:19.951Z
mcp.secret	"c5271cd9ef2e39da0c30282173a4f8e8384437825a96d2fe"	bootstrap	2026-12-24T08:31:54.290Z
\.


--
-- Data for Name: submission_comments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.submission_comments (comment_id, submission_id, author_id, author_type, body, created_at, updated_at, deleted_at, deleted_by) FROM stdin;
\.


--
-- Data for Name: submissions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.submissions (submission_id, task_id, claim_id, commit_refs, summary, self_test, known_gaps, artifacts, external_fact_ids, check_results, changed_files, changed_files_source, submitted_by, submitted_at, created_at) FROM stdin;
sub_92cab1653f86405eaac692b5bc922f28	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	clm_21e8d0e12a4349a9a219c44556c4e713	[{"repo":"SuperAgentPlusCloud","branch":"master","hash":"demo-first"}]	完成接口前缀迁移，但遗漏页面深链回落。	接口前缀测试通过，页面深链未覆盖。	["刷新项目深链返回 404"]	[]	[]	[]	[]	none	演示开发者A	2026-11-19T07:03:35.002Z	2026-11-19T07:03:35.002Z
sub_9eab7438fc8e45bf8f3d577f1f647917	task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	clm_fbda24376e754f02ad1719aca2725ed7	[{"repo":"SuperAgentPlusCloud","branch":"master","hash":"demo-final"}]	补齐 SPA 深链回落并完成旧路径迁移提示。	URL 契约测试全部通过。	[]	[]	[]	[]	[]	none	演示开发者B	2026-11-19T07:03:35.065Z	2026-11-19T07:03:35.065Z
sub_a554dc69fc6143c3bd7df99109bb6e0b	task_fb908fa93cd54e9a8b61401bd9c6ed58	clm_b0796d7e568a4b449c31848879ea89f8	[{"hash":"deadbeef"}]	完成	\N	[]	[]	[]	[]	[]	none	验收人	2026-12-01T08:26:02.159Z	2026-12-01T08:26:02.159Z
sub_bfaf435d397d41afb3a8620256909eba	task_673959f7e87c4a909b7284dccc9e4d29	clm_262c1377efb440e8971d416ae916d151	[{"hash":"e2ca9100db605053913b6f9c0941a5d75b90afb3"}]	改了点东西	\N	[]	[]	["fact_e0ea0be3c9764f0f8ff4d60d52c2c340"]	[]	["LICENSE","README.md"]	fact	验收人	2026-12-01T09:00:29.306Z	2026-12-01T09:00:29.306Z
sub_8084954bad494bec8e29c8a66070f1c0	task_dd4b1cd23a6e4f7f91d28663b8559996	clm_ef2ab6220d6246848416242b5a75014f	[{"repository":"self","hash":"53a119fa94afa5e0b5a72faac288fe4b36ef3dcf","message":"docs: 推荐核心概念重做，明确现状/要做/不要做"}]	docs: 推荐核心概念重做，明确现状/要做/不要做	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:14.642Z	2026-12-22T10:34:14.642Z
sub_941d71fcad494aa7873617092b707e23	task_0195fa9782134060aeadf6cdbdeb0797	clm_d56869257d824caa8eda5d120b8f6e6d	[{"repository":"self","hash":"53a119fa94afa5e0b5a72faac288fe4b36ef3dcf","message":"docs: 推荐核心概念重做，明确现状/要做/不要做"}]	docs: 推荐核心概念重做，明确现状/要做/不要做	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:24.915Z	2026-12-22T10:34:24.915Z
sub_78b1f33a73cc4ca79e0b3047a6d08f32	task_ad7c4ac53cd54d8a9a3f1f83e153306a	clm_abf5841df9b94da29798bd8e3f78ed5c	[{"repository":"self","hash":"fe3dc5cd110157dcbb11f7fc008f31fb1fce1483","message":"docs: 需求=任务、不记工时、阶段不硬卡"}]	docs: 需求=任务、不记工时、阶段不硬卡	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:25.124Z	2026-12-22T10:34:25.124Z
sub_9b5a485275474ded8aac4478d590a424	task_c181e44a9d36428580e7a95a1c177d56	clm_8aa566fc44264e8d8a642c7a82299ab7	[{"repository":"self","hash":"c88fa0e58f4d98528d167b71fbb70d7a8c2d589a","message":"docs: 多仓库关联 + 工作负载按承接需求数 + 清理假设/待确认"}]	docs: 多仓库关联 + 工作负载按承接需求数 + 清理假设/待确认	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:25.254Z	2026-12-22T10:34:25.254Z
sub_c8337f0f1540466cb41bf4bdc24a7448	task_50e2eec720374bb49a1949aa79766a61	clm_102cc14a56ae4608a3660b3d807815c0	[{"repository":"self","hash":"72228b0357c536abb28ffc617fd0f9fd867511f6","message":"docs: 补充落地约束（4 项目并发/多仓库/内网/数据优先）"}]	docs: 补充落地约束（4 项目并发/多仓库/内网/数据优先）	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:25.400Z	2026-12-22T10:34:25.400Z
sub_faffcd30cbbf4581a48ab0f8f5a87a42	task_247ec58cb0244a80b4c61a94012d69bb	clm_0fa7047d886049089c4cff7d2da7c0df	[{"repository":"self","hash":"0d2a28aac598cdaed76b860790e3105941ac9ed6","message":"docs: 修正定位（20 人团队/尽量不用第三方依赖/AI 辅助人兜底）"}]	docs: 修正定位（20 人团队/尽量不用第三方依赖/AI 辅助人兜底）	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:25.596Z	2026-12-22T10:34:25.596Z
sub_e61b8270be15461189d075cce373436c	task_c262dcbb69ec4f24a29dab6703b100e7	clm_e43f1ee19ccc4f5ab79f4ab1f4e9778c	[{"repository":"self","hash":"f838c47ccf8eeb7447a28993715a4aa9b23da132","message":"docs: 新增现状诊断与路线图（功能归类 + 问题清单 + Now/Next/Later）"}]	docs: 新增现状诊断与路线图（功能归类 + 问题清单 + Now/Next/Later）	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:25.921Z	2026-12-22T10:34:25.921Z
sub_d9ab965a561947739cfb48fea0de7b48	task_e273d2db2ed5426a867393710c930e8d	clm_4ef609ada924476e9cf45d42855e6db5	[{"repository":"self","hash":"89df9a00a124c121cefb1791577408416bd67efb","message":"docs: 新增模块划分与串联，记录三模块与五个串联机制"}]	docs: 新增模块划分与串联，记录三模块与五个串联机制	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:26.086Z	2026-12-22T10:34:26.086Z
sub_28d54c763c8a46eea553bc80addb310b	task_5131dc1fa7114f358920dc0c88aaf2eb	clm_1880e5748f4a4826868566074b35e7e7	[{"repository":"self","hash":"7ed9f582392722adea9f7f2faee2fd618d8f5f69","message":"docs: 归档历史设计到 docs/bak，新增平台 9 能力模型"}]	docs: 归档历史设计到 docs/bak，新增平台 9 能力模型	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:26.216Z	2026-12-22T10:34:26.216Z
sub_eb36070e11e141faa69daa87083a9b7e	task_f9b6f46659ef40d3977cb0a0f3682a9b	clm_8b80075199084e8d9bb8ac3848dffa16	[{"repository":"self","hash":"2056175149080b5caa1107f9a24ba30962259691","message":"feat: 记忆分层扩展为 9 层，新增领域知识与项目经验层"}]	feat: 记忆分层扩展为 9 层，新增领域知识与项目经验层	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:26.369Z	2026-12-22T10:34:26.369Z
sub_4b302a033fe946e28b6c0927b7acb3bc	task_f22b543d65594d0c97705ec24eecfc3a	clm_497073ceec074f3e86076e4d75fb8c79	[{"repository":"self","hash":"638a94c4df6c5668a88d5d8072db5f6f7bbd470d","message":"docs: 定位改为适用于各类行业信息化，行业背景知识为一等资产"}]	docs: 定位改为适用于各类行业信息化，行业背景知识为一等资产	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:26.620Z	2026-12-22T10:34:26.620Z
sub_27fb845e2e6d44549f05acf4a9f42349	task_e2ffb71e9f7b41e9902b7b5326be41a5	clm_3975e9048c6c49fbbe628397c9667204	[{"repository":"self","hash":"b50de26ca775b775ae81a8d47d684817be28f25c","message":"docs: 调整定位为小型团队自用全生命周期项目工作台"}]	docs: 调整定位为小型团队自用全生命周期项目工作台	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:26.895Z	2026-12-22T10:34:26.895Z
sub_62b4ddf5a7594b0d931046726989b30f	task_0a5e97bffc6f45c5bdc0f929bc201857	clm_20ceef6a80b1481cb1e41493a3b7965b	[{"repository":"self","hash":"575d545f83ea04d9a822390041ea77685906214c","message":"docs: 固化项目目标定位为多人协作、全程 AI 参与的全生命周期项目管理平台"}]	docs: 固化项目目标定位为多人协作、全程 AI 参与的全生命周期项目管理平台	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:27.044Z	2026-12-22T10:34:27.044Z
sub_aed9b70250b04d1f82bc34e68638bbfe	task_5eaaf2e36338437ba5fb75d2d27ca83b	clm_6d9352e9f4f0454ebb91fc08fb3926a1	[{"repository":"self","hash":"6fb981bad6896388fa40aba76049fa613c67df84","message":"feat: 完成 P12 跨项目负载按角色容量排序"}]	feat: 完成 P12 跨项目负载按角色容量排序	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:27.165Z	2026-12-22T10:34:27.165Z
sub_00abbac080f0486e8b015b0797b76402	task_4443885233ae4c6abe21e20faf2597c8	clm_4eb7bb7f1b194164942a9ccb5c820926	[{"repository":"self","hash":"f56c8883b9ab6772caa78ffaac35d623a09d9f42","message":"feat: 完成 P11 角色容量列与趋势周/月聚合"}]	feat: 完成 P11 角色容量列与趋势周/月聚合	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:27.294Z	2026-12-22T10:34:27.294Z
sub_35b5785dafb742ca89484ba685f9c40b	task_08fbd33d35724c98838d8363215b2196	clm_a8934f0309da415381f13da4179ad1db	[{"repository":"self","hash":"375715e293fddaef01159d1dff4adeb005a82000","message":"feat: 完成 P10 趋势时区本地化与角色容量"}]	feat: 完成 P10 趋势时区本地化与角色容量	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:27.432Z	2026-12-22T10:34:27.432Z
sub_23b497439c8046ab9adc5828b1d1bf96	task_c12193c60d9448efa1e93a1aa3f4580e	clm_4e24c41c15d641efa4caf531933daff7	[{"repository":"self","hash":"c87c9a22933ffe7eaf0077c9ccc688821ba466a8","message":"feat: 完成 P9 跨项目负载总览"}]	feat: 完成 P9 跨项目负载总览	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:27.664Z	2026-12-22T10:34:27.664Z
sub_e8ace905240f431a9ceaa7c3f7118f13	task_7af645c766644f42a1f916ad2e52fb8d	clm_74ffa939d723400281c8547932ce3a1f	[{"repository":"self","hash":"40c53ccb0104b135ffeadfd2c52b972f54ac4f42","message":"feat: 完成 P8 容量配置、负载趋势与指派分析"}]	feat: 完成 P8 容量配置、负载趋势与指派分析	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:27.932Z	2026-12-22T10:34:27.932Z
sub_b89b865299f4404ca6f94dbe0c43ecc3	task_ff2b7b44daf94000b86d7c7b69654f07	clm_b5475ff8d82a4dc1a6046b64fe17e9e5	[{"repository":"self","hash":"5400d347fad588202f7f2a2af323538d636da177","message":"feat: 完成 P0-P7 产品表面、评审记忆、反馈闭环与任务指派"}]	feat: 完成 P0-P7 产品表面、评审记忆、反馈闭环与任务指派	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:28.068Z	2026-12-22T10:34:28.068Z
sub_2d8a7604d91143c79b5b71e595f206f4	task_f0b4d3ad1cea468ea5adab8d59b61b26	clm_2c72b46921a94c42b8d71f6a40eaeacc	[{"repository":"self","hash":"a1eef5522c942721c53bcdc0da833341df92d7a6","message":"refactor: 分层记忆改为 registry 驱动"}]	refactor: 分层记忆改为 registry 驱动	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:28.200Z	2026-12-22T10:34:28.200Z
sub_21a3b7aab8204cf0bf60c8d69b742f86	task_1bc2557a687b4ef48a740c62084b2af0	clm_2895fe33afb24ababf531ecac52fff9f	[{"repository":"self","hash":"141820346d8b0a6f08e151622217648c37dc7597","message":"docs: 建立分层公共记忆、Token 纪律与临时产物治理"}]	docs: 建立分层公共记忆、Token 纪律与临时产物治理	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:28.330Z	2026-12-22T10:34:28.330Z
sub_f10dc0baea7444ea84c603c08ad634ac	task_3e4a089f6075450fb23f1c51adf3a4b5	clm_cceadf40978f48afa010f532f5862613	[{"repository":"self","hash":"f77b0db08d5bda77194473a89a8df97bab0b5e10","message":"需求类型、固定格式评估、判断点与按关注点拆解"}]	需求类型、固定格式评估、判断点与按关注点拆解	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:28.455Z	2026-12-22T10:34:28.455Z
sub_2b7d7ca1bb42430a82dbcc96eb9a10ab	task_387fcd1ffd1f4848ba4f40b84e852377	clm_0288c1fffc7e4b049d0381eaa6123e01	[{"repository":"self","hash":"a335e9519eee7cc70ceab250cbdaec60ce03858c","message":"模块边界：任务声明允许路径，提交比对实际改动文件"}]	模块边界：任务声明允许路径，提交比对实际改动文件	\N	[]	[]	[]	[]	["center/src","web/src"]	self	act_self_dev	2026-12-22T10:34:28.753Z	2026-12-22T10:34:28.753Z
\.


--
-- Data for Name: task_fact_links; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.task_fact_links (task_id, fact_id, linked_by, linked_at) FROM stdin;
\.


--
-- Data for Name: tasks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.tasks (task_id, project_id, requirement_id, serves_item_ids, related_question_id, purpose, scope, non_scope, done_when, acceptance_evidence, blocked_by, status, revision, role_hint, concern, allowed_paths, assignee_id, assigned_by, assigned_at, assignment_source, is_simple, simple_change, updated_at, created_by, created_at) FROM stdin;
task_f98ac1bf61444b5d9e18aa2b1c7dfa9c	prj_cbc7f98fa1aa4512940854c7c8056e9a	req_9ef67e6ca2594673b370aec02df492e6	["item_2375a4ffab464548be13f17b463ded15"]	\N	迁移路由与 API 前缀，旧路径返回迁移提示。	router、api 封装与测试。	不改核心链状态机。	["新前缀下深链刷新可用","旧根路径返回 308 或迁移提示"]	["构建通过","端到端脚本通过"]	[]	accepted	5	\N	other	[]	\N	\N	\N	\N	f	\N	\N	演示	2026-11-19T07:03:34.969Z
task_fee51cc667c145d083ab6b9f958cdaf4	prj_cbc7f98fa1aa4512940854c7c8056e9a	req_9ef67e6ca2594673b370aec02df492e6	[]	qst_d3448daf63d5421390beb2dba1e51b45	确认导出策略	x	\N	["答复已记录"]	[]	[]	open	1	\N	other	[]	\N	\N	\N	\N	f	\N	\N	验收	2026-12-01T06:49:03.955Z
task_fb908fa93cd54e9a8b61401bd9c6ed58	prj_cbc7f98fa1aa4512940854c7c8056e9a	req_9ef67e6ca2594673b370aec02df492e6	["item_115958c4da91423a86020b010c16de1c"]	\N	验收演示	x	\N	[{"text":"命令跑通","check":{"kind":"command","run":"npm test"}},{"text":"文档已更新","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	验收	2026-12-01T08:26:02.098Z
task_673959f7e87c4a909b7284dccc9e4d29	prj_cbc7f98fa1aa4512940854c7c8056e9a	req_9ef67e6ca2594673b370aec02df492e6	["item_115958c4da91423a86020b010c16de1c"]	\N	边界演示	x	\N	[{"text":"改了数据库层","check":{"kind":"manual"}}]	[]	[]	submitted	3	\N	other	["center/src/db/**"]	\N	\N	\N	\N	f	\N	\N	验收	2026-12-01T09:00:29.239Z
task_dd4b1cd23a6e4f7f91d28663b8559996	prj_self_superagentpluscloud	req_fdc99e657999480189e955fddb31f354	[]	\N	立项：明确 20 人团队、4 项目并发、多仓库、内网自用	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	submitted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:14.527Z
task_0195fa9782134060aeadf6cdbdeb0797	prj_self_superagentpluscloud	req_146700d9ab7a4627ace3389374a67ed0	[]	\N	需求：需求类型从 6 种简化到 3 种，评估字段改为可选	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:24.737Z
task_ad7c4ac53cd54d8a9a3f1f83e153306a	prj_self_superagentpluscloud	req_5d2b9f4b0e7b4df9a4258fa1012151ed	[]	\N	设计：平台三模块划分与 9 能力模型	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:25.054Z
task_c181e44a9d36428580e7a95a1c177d56	prj_self_superagentpluscloud	req_094f96a44f15409f9a2f94cba95b354f	[]	\N	开发：记忆分层从 7 层扩展到 9 层，新增领域知识与项目经验	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:25.196Z
task_50e2eec720374bb49a1949aa79766a61	prj_self_superagentpluscloud	req_98fb052746294fc4834c7495d9c0c478	[]	\N	验收：全量测试、e2e、web build、memory check 全绿	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:25.350Z
task_247ec58cb0244a80b4c61a94012d69bb	prj_self_superagentpluscloud	req_463bf1f66a404c71a57936c0a024e692	[]	\N	发布：Docker 多阶段构建，内网单容器部署	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:25.489Z
task_c262dcbb69ec4f24a29dab6703b100e7	prj_self_superagentpluscloud	req_8d6536a331c449ccb02c9377ab3c960f	[]	\N	运维：多仓库关联与工作负载口径按承接需求数	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:25.770Z
task_e273d2db2ed5426a867393710c930e8d	prj_self_superagentpluscloud	req_0bbbe254343e4acba7b1417d1866c758	[]	\N	复盘：本项目开发过程作为样例数据落库，页面可见	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:26.037Z
task_5131dc1fa7114f358920dc0c88aaf2eb	prj_self_superagentpluscloud	req_3cd121c967c9488699c435085d963371	[]	\N	P0 产品表面：Today/Inbox/搜索/Quick Change	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:26.166Z
task_f9b6f46659ef40d3977cb0a0f3682a9b	prj_self_superagentpluscloud	req_05c92755900148908c5eeb663a070a6a	[]	\N	P1 评审与记忆：Review Workspace + Memory Panel	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:26.302Z
task_f22b543d65594d0c97705ec24eecfc3a	prj_self_superagentpluscloud	req_f9b1ec3ca4804878ab2c34d4d0caccf7	[]	\N	P2 评审列表与跨项目聚合	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:26.489Z
task_e2ffb71e9f7b41e9902b7b5326be41a5	prj_self_superagentpluscloud	req_ec3399cf2da24f77bd0edb84e9dcd9de	[]	\N	P3 运营化：项目 SLA、全局评审、Agent 控制台	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:26.794Z
task_0a5e97bffc6f45c5bdc0f929bc201857	prj_self_superagentpluscloud	req_ff9dae14373b4df0920fddb96795b4d4	[]	\N	P4 团队与部署：成员角色、Docker 部署	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:26.997Z
task_5eaaf2e36338437ba5fb75d2d27ca83b	prj_self_superagentpluscloud	req_236e36921c0541efb248c9f8ba3aefae	[]	\N	P5 反馈闭环：提交/收集/分诊/转需求	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:27.117Z
task_4443885233ae4c6abe21e20faf2597c8	prj_self_superagentpluscloud	req_ac51539b97874ab0aff035d87679a447	[]	\N	P6 任务指派：负责人、批量指派、归因建议	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:27.243Z
task_08fbd33d35724c98838d8363215b2196	prj_self_superagentpluscloud	req_d960035acb794a4899de1e636255648c	[]	\N	P7 工作负载：负载视图、指派 SLA、批量改派	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:27.377Z
task_c12193c60d9448efa1e93a1aa3f4580e	prj_self_superagentpluscloud	req_e79ae3b43926458c9da8a8d8421a82c1	[]	\N	P8 容量与趋势：项目容量、7/14/30/90 天趋势、指派分析	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:27.555Z
task_7af645c766644f42a1f916ad2e52fb8d	prj_self_superagentpluscloud	req_5cd620b818d24838ac3b3550db5180ed	[]	\N	P9 跨项目负载总览	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:27.832Z
task_ff2b7b44daf94000b86d7c7b69654f07	prj_self_superagentpluscloud	req_04f5161c242f452a94683b1cf8275df6	[]	\N	P10 趋势时区本地化与角色容量	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:28.019Z
task_f0b4d3ad1cea468ea5adab8d59b61b26	prj_self_superagentpluscloud	req_92e07962445a49b698cf64b12196e824	[]	\N	P11 角色容量列与趋势周/月聚合	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:28.148Z
task_1bc2557a687b4ef48a740c62084b2af0	prj_self_superagentpluscloud	req_0d4ca59c71454f01afe8928b11150a07	[]	\N	P12 跨项目负载按角色容量排序	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:28.278Z
task_3e4a089f6075450fb23f1c51adf3a4b5	prj_self_superagentpluscloud	req_0cc2148b2c1447d59c8a854bec2c6ac7	[]	\N	P13 概念简化：需求类型 3 种、评估可选、判断点按需	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:28.407Z
task_387fcd1ffd1f4848ba4f40b84e852377	prj_self_superagentpluscloud	req_104fc2e1e9b84c12a1d65014578ef8ab	[]	\N	P14 主干降级为可选来源，本项目历史作为样例数据	\N	\N	[{"text":"实现并验证","check":{"kind":"manual"}}]	[]	[]	accepted	3	\N	other	[]	\N	\N	\N	\N	f	\N	\N	act_self_owner	2026-12-22T10:34:28.633Z
\.


--
-- Data for Name: trunk_changes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.trunk_changes (change_id, project_id, trigger_requirement_id, old_item_ids, proposed_item_ids, reason, impact_assessment, confirmed_by, confirmed_at, effective_at, policy_ref, status, created_at, confirmed_actor_type) FROM stdin;
chg_420512ace2964b0da990ddb809c82c75	prj_cbc7f98fa1aa4512940854c7c8056e9a	\N	["item_ddc7474297c24e588c6d6d8150bb29fa"]	["item_00da1e2993ad47279daa4e85350f02b3"]	从 CRUD 面板改为围绕主干与影响的工作台。	影响面板全部视图与导航分组，需要逐页确认。	演示	2026-11-19T07:03:35.133Z	2026-11-19T07:03:35.171Z	\N	in_effect	2026-11-19T07:03:35.110Z	legacy
\.


--
-- Data for Name: trunk_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.trunk_items (item_id, project_id, kind, statement, rationale, scope, topic, granularity, status, valid_from, valid_until, relations, source_refs, created_at, created_by, confirmed_at, confirmed_by, superseded_by, confirmed_actor_type) FROM stdin;
item_115958c4da91423a86020b010c16de1c	prj_cbc7f98fa1aa4512940854c7c8056e9a	goal	让当前有效主干、判断依据与影响处置可见可操作。	\N	project	\N	topic	active	\N	\N	[]	[]	2026-11-19T07:03:34.537Z	演示	2026-11-19T07:03:34.569Z	演示	\N	legacy
item_ddc7474297c24e588c6d6d8150bb29fa	prj_cbc7f98fa1aa4512940854c7c8056e9a	scope	中心服务维护权威记录，客户端只与中心交互。	\N	project	\N	topic	superseded	\N	\N	[]	[]	2026-11-19T07:03:34.597Z	演示	2026-11-19T07:03:34.618Z	演示	item_00da1e2993ad47279daa4e85350f02b3	legacy
item_0abfe4e66b854a0eb8ba509205f6910b	prj_cbc7f98fa1aa4512940854c7c8056e9a	capability	AI 只产出建议，不产生已生效状态。	\N	project	\N	topic	active	\N	\N	[]	[]	2026-11-19T07:03:34.641Z	演示	2026-11-19T07:03:34.660Z	演示	\N	legacy
item_2375a4ffab464548be13f17b463ded15	prj_cbc7f98fa1aa4512940854c7c8056e9a	interface	页面与接口统一使用 /sap-cloud/* 前缀。	\N	project	\N	topic	active	\N	\N	[]	[]	2026-11-19T07:03:34.684Z	演示	2026-11-19T07:03:34.704Z	演示	\N	legacy
item_417fc1f8947f464988657015d4fdd589	prj_cbc7f98fa1aa4512940854c7c8056e9a	data_contract	一期默认 SQLite，后续可接 PostgreSQL。	\N	project	\N	topic	active	\N	\N	[]	[]	2026-11-19T07:03:34.730Z	演示	2026-11-19T07:03:34.747Z	演示	\N	legacy
item_00da1e2993ad47279daa4e85350f02b3	prj_cbc7f98fa1aa4512940854c7c8056e9a	capability	面板以主干、判断、执行与影响组织，而非 CRUD 表格。	\N	project	\N	topic	active	\N	\N	[]	[]	2026-11-19T07:03:35.110Z	\N	2026-11-19T07:03:35.171Z	演示	\N	\N
item_d599f55e289d425a86318be0b763b14d	prj_self_superagentpluscloud	architecture_decision	项目定位：小型团队自用全生命周期项目工作台	项目管理 + 开发协同 + 多层记忆一体；AI 辅助，人决策人担责；适用于各类行业信息化，行业背景知识是一等资产。	project	\N	topic	active	\N	\N	[]	[]	2026-12-22T10:31:53.244Z	act_self_owner	\N	\N	\N	\N
item_f2afd9f285034e7f8536479a7727334d	prj_self_superagentpluscloud	architecture_decision	平台三模块划分与串联	项目管理 / 开发协同 / 多层记忆，以项目为锚点，靠对象关联 + 事件流 + 决策反哺 + AI 上下文组装串起来。	project	\N	topic	active	\N	\N	[]	[]	2026-12-22T10:31:53.282Z	act_self_owner	\N	\N	\N	\N
item_08d456c22d5246b0a2fc46160d202a04	prj_self_superagentpluscloud	architecture_decision	平台 9 能力模型	记得住→讲得清→感知变化→判断影响→建立信任→做得出来→验证对错→管得起来→传得下去。	project	\N	topic	active	\N	\N	[]	[]	2026-12-22T10:31:53.310Z	act_self_owner	\N	\N	\N	\N
item_26c07147d706496492b36259911cf8be	prj_self_superagentpluscloud	architecture_decision	记忆分层扩展为 9 层	新增 L4 领域知识与 L6 项目经验；权威→L5，共享→L7，证据→L8；加生命周期阶段映射。	project	\N	topic	active	\N	\N	[]	[]	2026-12-22T10:31:53.352Z	act_self_owner	\N	\N	\N	\N
item_5b1778beb6574479a777779302fdb0d6	prj_self_superagentpluscloud	architecture_decision	核心概念重做优先于渐进优化	概念过载是影响未来推进的隐患，先重做概念模型，保留数据层，UI 渐进。	project	\N	topic	active	\N	\N	[]	[]	2026-12-22T10:31:53.374Z	act_self_owner	\N	\N	\N	\N
item_2e508a927407437abae220370c6b8a9b	prj_self_superagentpluscloud	architecture_decision	阶段不硬卡	立项/需求/设计/开发/验收/发布/运维/复盘都要有入口，但不强制闭环；缺上游产物不阻塞下游。	project	\N	topic	active	\N	\N	[]	[]	2026-12-22T10:31:53.407Z	act_self_owner	\N	\N	\N	\N
item_ed0e38b672304a56b4b9e97de08f0d65	prj_1a36171822df45cd845e51349a3802e1	business_rule	读取模型计算结果/成果流量时只读 outlet.csv 中的 qcms 列（qcms[i]）：不读 QJ.csv，也不做任何回退（outlet.csv 缺数/读不到就让它空或报错，不要改读其他文件）。用户确认平台最开始的口径就是读 outlet.csv 的 qcms，从未要求过 QJ.csv；宁可暴露错误也不能用其他输出掩盖问题。此口径暂定适用于平台成果读…	读取模型计算结果/成果流量时只读 outlet.csv 中的 qcms 列（qcms[i]）：不读 QJ.csv，也不做任何回退（outlet.csv 缺数/读不到就让它空或报错，不要改读其他文件）。用户确认平台最开始的口径就是读 outlet.csv 的 qcms，从未要求过 QJ.csv；宁可暴露错误也不能用其他输出掩盖问题。此口径暂定适用于平台成果读取（含成果河段/节点曲线、上游成果注入、流量提取）；QJ.csv 仍可作为模型原始文件保留，但平台不得把它当河道流量或回退数据源。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:30"]	2026-12-23T12:07:13.118Z	skby2-memory-import	\N	\N	\N	\N
item_2da1208115b340bba5dd998f75d2a9ec	prj_1a36171822df45cd845e51349a3802e1	business_rule	模型参数以参数提供方为准：计算时以基础 <UNITCD>/data/params.csv 为唯一事实源。受模型限制，一个 chan 能接入的上游河道数量有限，参数提供方会按自己的规则对超出的上游关系做“飞线”处理（会影响精度，但能满足计算）。我们无法/不得自行修改这类模型参数（如 nchan.upst_inflow*、FRVCD/TRVCD），发现问题只能…	模型参数以参数提供方为准：计算时以基础 <UNITCD>/data/params.csv 为唯一事实源。受模型限制，一个 chan 能接入的上游河道数量有限，参数提供方会按自己的规则对超出的上游关系做“飞线”处理（会影响精度，但能满足计算）。我们无法/不得自行修改这类模型参数（如 nchan.upst_inflow*、FRVCD/TRVCD），发现问题只能反馈给模型参数提供方，由他们修改；不要依据矢量数据（RIVL.INDCD/ONDCD）自行重写作为计算依据。数据诊断可检查单元内 upst_inflow 回环并出报告，但修复须走参数提供方。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:16"]	2026-12-23T12:07:13.130Z	skby2-memory-import	\N	\N	\N	\N
item_6d271027473b4dc59e48389ce7175f2e	prj_1a36171822df45cd845e51349a3802e1	business_rule	本地容器规则：改 server-py / precip-py / 配置后必须 docker restart（Python 不热加载）；只改 www/dist 不用重启，改前端在 www 执行 npm run build。docker-compose.backend.yml 会创建容器 skby2-backend，不要拿它重启 skby2；日常用 docke…	本地容器规则：改 server-py / precip-py / 配置后必须 docker restart（Python 不热加载）；只改 www/dist 不用重启，改前端在 www 执行 npm run build。docker-compose.backend.yml 会创建容器 skby2-backend，不要拿它重启 skby2；日常用 docker-compose.yml（容器名 skby2）。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:4"]	2026-12-23T12:07:13.140Z	skby2-memory-import	\N	\N	\N	\N
item_62af321ab9e04383a9d3593faf4963f5	prj_1a36171822df45cd845e51349a3802e1	goal	当前重点：平台核心 V2（资源 / 权限 / 方案树 / 成果库，见 docs/架构V2-资源权限与方案管理.md）；原平台既有功能（时空变源模型运维层）保留但不再作为扩展重点；旧代码不删、不推倒重来，新核心独立生长，迁移时旧平台只读。	当前重点：平台核心 V2（资源 / 权限 / 方案树 / 成果库，见 docs/架构V2-资源权限与方案管理.md）；原平台既有功能（时空变源模型运维层）保留但不再作为扩展重点；旧代码不删、不推倒重来，新核心独立生长，迁移时旧平台只读。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:3"]	2026-12-23T12:07:13.149Z	skby2-memory-import	\N	\N	\N	\N
item_1aac6b8e08d743c08a0ca5bfa7e15903	prj_1a36171822df45cd845e51349a3802e1	scope	项目术语：大平台 / 集成平台 = water-model-platform，源平台 / 原平台 = www；现阶段源平台部分页面和其他模型平台页面以 iframe 嵌入大平台；server-py / precip-py 可能为大平台提供额外接口，water-model-platform/js/router.js 维护这些接口。	项目术语：大平台 / 集成平台 = water-model-platform，源平台 / 原平台 = www；现阶段源平台部分页面和其他模型平台页面以 iframe 嵌入大平台；server-py / precip-py 可能为大平台提供额外接口，water-model-platform/js/router.js 维护这些接口。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:2"]	2026-12-23T12:07:13.158Z	skby2-memory-import	\N	\N	\N	\N
item_720ced7facdc4e62911f8a4e5ec51844	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	2026-12-21 成果管理（ResultsManagement.vue）改为三个顶层标签页，默认「成果库」：1) 成果库——左侧筛选/列表/管理操作，右侧选中成果摘要 + 管理该成果/进入过程分析；2) 过程分析——隐藏列表，顶部成果下拉选择，展示地图+播放+过程线+特征值（阶段栅格仍三列，stage 跨 1/3 列、analysis 第3列）；3) …	2026-12-21 成果管理（ResultsManagement.vue）改为三个顶层标签页，默认「成果库」：1) 成果库——左侧筛选/列表/管理操作，右侧选中成果摘要 + 管理该成果/进入过程分析；2) 过程分析——隐藏列表，顶部成果下拉选择，展示地图+播放+过程线+特征值（阶段栅格仍三列，stage 跨 1/3 列、analysis 第3列）；3) 对比分析——左侧列表勾选叠加对比，右侧只显示过程对比+特征值差异（analysis 跨 2/-1）。切换非成果库标签会重置批量管理模式；<=1240/<=900 有堆叠覆盖。API/后端未变。www npm run build + npm test 11 passed。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:46"]	2026-12-23T12:07:13.166Z	skby2-memory-import	\N	\N	\N	\N
item_fd60b96a13bf45a88a48bde3b86182ff	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	2026-12-21 成果管理基础闭环：服务端 /api/skby/calc_results 的列表默认隐藏 STATUS='archived'（include_archived=true 可含归档，归档排后）；新增 PUT /{id}/meta（RESULT_NAME/REMARK）、PUT /{id}/archive（{archived:bool}，软…	2026-12-21 成果管理基础闭环：服务端 /api/skby/calc_results 的列表默认隐藏 STATUS='archived'（include_archived=true 可含归档，归档排后）；新增 PUT /{id}/meta（RESULT_NAME/REMARK）、PUT /{id}/archive（{archived:bool}，软删除只改 STATUS，不删行/快照文件）、POST /batch（action archive|restore, result_ids）、GET /{id}/download（zip 含 output/、data/、result.json；目录必须位于数据根内，临时 zip 用后台清理）。前端 ResultsManagement.vue：#批量管理 与叠加对比 picked 分离（managePicked、MAX_PICKED 对比上限不受影响）；每行 ⋯ 打开成果管理弹窗（改名/备注/归档/恢复/下载）；列表头有显示已归档；选中成果摘要条显示工程/方案/起报/单元/出口洪峰/风险窗口统计/备注/状态。删除只做软归档，不物理删除快照。测试：server-py/tests/test_result_management.py 4 passed；结果/缓存/方案物化回归 14 passed；www npm run build 成功；已重启 skby-hn43、skby2 healthy。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:45"]	2026-12-23T12:07:13.173Z	skby2-memory-import	\N	\N	\N	\N
item_f4deb1aa624d4b8fb791e58f7d5bbf02	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	2026-12-21 计算准备阶段多线程化：routers/simu_data/common.py 新增 _parallel_units（ThreadPoolExecutor，最多32线程，进度按原单元顺序单调上报），_prepare_run_inputs 的逐单元入流和 _load_rainfall_to_units 的逐单元组装/写 data.csv …	2026-12-21 计算准备阶段多线程化：routers/simu_data/common.py 新增 _parallel_units（ThreadPoolExecutor，最多32线程，进度按原单元顺序单调上报），_prepare_run_inputs 的逐单元入流和 _load_rainfall_to_units 的逐单元组装/写 data.csv 均并发；共用雨量仍只取一次。utils/precip_adapter.fetch_rainfall_window 现在并发取预报段与实测段（合并仍先预报后实测），预报复用 _fetch_fore_safe。core/executor_stvs_async.py 新增 _run_parallel_prep，方案物化后的逐单元 RIVL_FLOW、上游节点注入、_apply_reservoir_observed_sources 都并发（异常按输入顺序抛出第一个）；plan_materialize 已经有自己的线程池。测试：test_run_prep_progress/test_rainfall_v2_format/test_resobs_api/test_plan_materialize 共48 passed；executor 测试仍为 24 passed + 3 个既有场景前缀失败。已重启 skby-hn43、skby2 均 healthy。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:44"]	2026-12-23T12:07:13.181Z	skby2-memory-import	\N	\N	\N	\N
item_50eeb132f9224925a4233b0bfbf4a514	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	2026-12-21 一键保存成果慢的优化：根因是 /api/skby/calc_results/save 逐文件顺序 shutil.copy2（全省一次 2205 个文件、约 248.7 MB，CPU 不会高，属 I/O 等待）。已改为 ThreadPoolExecutor 并发复制，workers=min(32, max(8, cpu*4))，mani…	2026-12-21 一键保存成果慢的优化：根因是 /api/skby/calc_results/save 逐文件顺序 shutil.copy2（全省一次 2205 个文件、约 248.7 MB，CPU 不会高，属 I/O 等待）。已改为 ThreadPoolExecutor 并发复制，workers=min(32, max(8, cpu*4))，manifest 顺序保持；前端 FullSimulation.saveAllResults 多方案保存也改为最多 3 个 save 请求并发。本机同一批文件基准：顺序 1.97s → 8线程 0.47s → 16线程 0.41s → 32线程 0.34s（约 5.8x）。单元测试/接口关联测试 6 passed，前端 npm run build 通过；已重启 skby-hn43、skby2 均 healthy。注意容器/宿主机挂载盘若更慢，磁盘占用仍可能不高但耗时主要在系统调用延迟；overwrite 时旧快照 rmtree 仍是顺序。HUNAN_DEFAULT_P100 的 2205 文件是本次基准。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:43"]	2026-12-23T12:07:13.188Z	skby2-memory-import	\N	\N	\N	\N
item_8d332db4ea9e473e8935df83f75dc110	prj_1a36171822df45cd845e51349a3802e1	other	2026-12-21 湖南预报模型页风险统计为 0 的根因与修复：FullSimulation.vue 的 refreshRiskStats()/loadPlayAlerts()/loadRiverStatus()/openCsvViewer() 只按 selectedScenario||selectedRegion 取 scenario，方案试算时二者为…	2026-12-21 湖南预报模型页风险统计为 0 的根因与修复：FullSimulation.vue 的 refreshRiskStats()/loadPlayAlerts()/loadRiverStatus()/openCsvViewer() 只按 selectedScenario||selectedRegion 取 scenario，方案试算时二者为空，请求 risk-river 落到 HUNAN.proto（不存在）而被 catch 后保留初始 0；而方案运行实际按当前方案代码（如 DEFAULT_P100）落 HUNAN_DEFAULT_P100.proto（已含风险数据）。已统一改为 currentPlan.value?.plancd || selectedScenario.value || selectedRegion.value || ''（与 river-flow 曲线取数一致），并 npm run build 生成新 dist。验证：HUNAN_DEFAULT_P100.proto 有 2526 条风险河段，蓝 1070/黄 481/橙 178/红 797，AFF110014B200000 为红、峰值 250.289（截图里 250.289 > Q100 200.9 却统计为 0 即此因）。刷新页面时需强刷以加载新 dist。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:42"]	2026-12-23T12:07:13.197Z	skby2-memory-import	\N	\N	\N	\N
item_0d2214b56fd34a5dbdec370da8f3dd6f	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	设计洪水/风险阈值缓存约定（2026-12-21 落地）：routers/calc_results.py 的 _RISK_PROCESS_CACHE / _RISK_ALERT_CACHE 按 result_id 缓存风险过程与告警，设计洪水表变化后必须失效。已加 clear_result_risk_caches()；risk_process/risk_a…	设计洪水/风险阈值缓存约定（2026-12-21 落地）：routers/calc_results.py 的 _RISK_PROCESS_CACHE / _RISK_ALERT_CACHE 按 result_id 缓存风险过程与告警，设计洪水表变化后必须失效。已加 clear_result_risk_caches()；risk_process/risk_alerts 每次取缓存前用 TZX_DESIGN_FLOOD_B 的 COUNT + 各频率 SUM 签名检测外部改库（脚本直改 SQLite 也能自动清），并在 design_flood 导入成功后、set_risk_level_config 保存后显式清缓存。测试：tests/test_risk_cache_invalidation.py（3 passed）。/design-flood/levels 和 river_map._load_design_flood 本身不缓存，每次查 DB；但成果风险缓存若未失效，已生成成果仍显示旧阈值结果，需清缓存/重启。2026-12-21 已重启 skby-hn43、skby2 验证 healthy。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:41"]	2026-12-23T12:07:13.204Z	skby2-memory-import	\N	\N	\N	\N
item_eca1a16216cf48b28067e34ce1416344	prj_1a36171822df45cd845e51349a3802e1	other	2026-12-21 湖南设计洪水表 TZX_DESIGN_FLOOD_B 临时测试口径演进：原值 1x → 乘以 0.1 → 再乘以 2 → 再乘以 0.75，当前 = 原始设计洪水的 0.15 倍（3/20）。操作范围一直是全部 14592 行的 Q_5YEAR/Q_10YEAR/Q_20YEAR/Q_50YEAR/Q_100YEAR；Q_2YEAR …	2026-12-21 湖南设计洪水表 TZX_DESIGN_FLOOD_B 临时测试口径演进：原值 1x → 乘以 0.1 → 再乘以 2 → 再乘以 0.75，当前 = 原始设计洪水的 0.15 倍（3/20）。操作范围一直是全部 14592 行的 Q_5YEAR/Q_10YEAR/Q_20YEAR/Q_50YEAR/Q_100YEAR；Q_2YEAR 仍为 NULL，AREA/WSCD 未改。例：WFF1035U 的 Q100 643.9（原）→64.39→128.78→96.585（当前）；WFF1034I 的 Q100 1033→103.3→206.6→154.95（当前）。备份：0.1x 修改前 tmp/design_flood_div10_backup_20261221_120241/；2x 修改前 tmp/design_flood_backup_20261221_120641/；0.75x 修改前 tmp/design_flood_backup_20261221_131106/。源 shp/Excel 未改，重跑 design_flood import 会恢复 1x。单元级值展开到每个 WSCD 的问题仍在。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:40"]	2026-12-23T12:07:13.211Z	skby2-memory-import	\N	\N	\N	\N
item_62c9bb56e9a241219636ddcb6ef254e4	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	2026-12-21 用户确认并落地“方案/情景 params.csv 只是运行期派生缓存”的口径：每次计算前按“方案 CONFIG（PARAMS/HRU_BIND/RIVL_FLOW/UPSTREAM_FLOW）+ 当前基础 data/params.csv”强制重建，不再以文件已存在跳过，也不再从旧 scenario params 继承 chan_res…	2026-12-21 用户确认并落地“方案/情景 params.csv 只是运行期派生缓存”的口径：每次计算前按“方案 CONFIG（PARAMS/HRU_BIND/RIVL_FLOW/UPSTREAM_FLOW）+ 当前基础 data/params.csv”强制重建，不再以文件已存在跳过，也不再从旧 scenario params 继承 chan_resObs/chan_type。实现：core/plan_materialize.py 去掉 only_missing 跳过和 prev_bind，构建时只信方案配置；core/executor_stvs.prepare_execution（单元级同步路径）和 core/executor_stvs_async.StvsAsyncRun._prep_inputs（project/region/full 的 SimuSession 路径）开跑前都调 materialize_plan(normalize_config(cfg, units), units)，材料化失败/有 errors 直接中止运行；方案保存时仍会物化但仅作缓存。历史成果快照保留旧 params，不追溯。新增 tests/test_plan_materialize.py 覆盖强制重建、旧 scenario 绑定不继承、两条执行路径都会重建；两组 executor 测试 fixture 对假单元 stub 了 materialize_plan。注意：并发 run 共用一个 data_<方案> 目录、基础 params 运行中被修改时的版本一致性/原子写保护尚未实现；resObs 绑定仍由方案页先写 scenario 再 savePlanConfig 同步 RIVL_FLOW（方案 UI 已记录），其他直接改 scenario params 的入口未改。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:37"]	2026-12-23T12:07:13.218Z	skby2-memory-import	\N	\N	\N	\N
item_5629df2937e64c74b96a9902260176bc	prj_1a36171822df45cd845e51349a3802e1	business_rule	2026-12-21 用户明确指示“将湖南所有的河段的 chan_type 都改为 51，后面根据率定结果再看”。已直接把 data_hn43 下 Hunan 315 个计算单元的基础 data/params.csv 全部改为 chan_type=51（共 14612 条 nchan 行；197 个单元原为 4，共 10006 行 4→51，其余 118 …	2026-12-21 用户明确指示“将湖南所有的河段的 chan_type 都改为 51，后面根据率定结果再看”。已直接把 data_hn43 下 Hunan 315 个计算单元的基础 data/params.csv 全部改为 chan_type=51（共 14612 条 nchan 行；197 个单元原为 4，共 10006 行 4→51，其余 118 个单元原本已全 51）。仅改基础 data/params.csv；各情景目录由平台 _ensure_scenario_base_files 在下次运行时按新 base stamp 同步（会保留 chan_resObs 绑定）。原文件备份在 tmp/hunan_chan_type51_backup_20261221_102903/，只改 chan_type 列、其余列未变。重要风险：原 type4 的 197 个单元全部是 RunModel.jar 4888512c 旧版；实测该旧 jar 的 type51 在含 source 的通道上会约缩成 1/4（WFF1035_002 AFF1035T 峰 465 vs 源 1859，仓库 jar 则 1859），其余 118 个原 51 单元用的是 3597ab42/d6f32815。后续率定需注意此 jar/type 不匹配，必要时改回或统一 jar。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:36"]	2026-12-23T12:07:13.225Z	skby2-memory-import	\N	\N	\N	\N
item_557a2c9bc3c347a7b2e0c530c47f3f50	prj_1a36171822df45cd845e51349a3802e1	other	2026-12-21 在 tmp 副本对 WFF1035_002 把全部 7 个通道的 chan_type 从 4 改为 51（Lag=120min）测试：1) 当前单元旧 jar（4888512c）下 AFF1035U 首值 3.72、峰 479.12，出口峰 490.67，14953/15976 的尖峰消失；但 AFF1035T 峰仅 465.1≈上游…	2026-12-21 在 tmp 副本对 WFF1035_002 把全部 7 个通道的 chan_type 从 4 改为 51（Lag=120min）测试：1) 当前单元旧 jar（4888512c）下 AFF1035U 首值 3.72、峰 479.12，出口峰 490.67，14953/15976 的尖峰消失；但 AFF1035T 峰仅 465.1≈上游 1859/4，旧 jar 的 51 滞时路由把流量缩成约 1/4。2) 换仓库 java/RunModel.jar 后 AFF1035T/AFF1035U/出口峰分别为 1859.54/1873.56/1885.11，接近上游 1859 且无放大。结论：改为 51 能绕开 type=4 运动波路由的上游状态串扰，但改变路由类型/滞时会改变过程形态，且旧 jar 对 type 51 有约 1/4 的差异；只能作为定位/临时试验，不能直接当生产修复。生产 params 未改。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:35"]	2026-12-23T12:07:13.234Z	skby2-memory-import	\N	\N	\N	\N
item_25ebeb7a149b448983b5fec9d1265358	prj_1a36171822df45cd845e51349a3802e1	business_rule	precip-py 命名坑：data_source.mode 的值是 'stapi'（无下划线），对应配置段名是 'st_api'（有下划线）；不要写成 mode='st_api'。旧版 paths.py 的 DATA_MODES 只有 api/db，会报“mode 非法: 'stapi'；只接受 api / db”，需更新到含 stapi 的代码（pat…	precip-py 命名坑：data_source.mode 的值是 'stapi'（无下划线），对应配置段名是 'st_api'（有下划线）；不要写成 mode='st_api'。旧版 paths.py 的 DATA_MODES 只有 api/db，会报“mode 非法: 'stapi'；只接受 api / db”，需更新到含 stapi 的代码（paths.py + adapters/stapi_adapter.py）。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:26"]	2026-12-23T12:07:13.286Z	skby2-memory-import	\N	\N	\N	\N
item_3d08e59611f7418582a000921c4b71ab	prj_1a36171822df45cd845e51349a3802e1	business_rule	雨量点样式唯一来源 www/src/components/map/rainStyle.js：同一缩放层级内圆点半径相同、不随雨量大小变化（只用颜色分雨量级），但半径/描边宽度随 zoom 分层缩放（z6→1.0px，z8→1.6，z10→2.6，z12→4px；描边 0.5→1.5px），无雨点（drp_sum<=0 白底黑圈）低 zoom 淡化（z6 0…	雨量点样式唯一来源 www/src/components/map/rainStyle.js：同一缩放层级内圆点半径相同、不随雨量大小变化（只用颜色分雨量级），但半径/描边宽度随 zoom 分层缩放（z6→1.0px，z8→1.6，z10→2.6，z12→4px；描边 0.5→1.5px），无雨点（drp_sum<=0 白底黑圈）低 zoom 淡化（z6 0.35→z10 1）避免几千站糊成一片。改样式只改 rainStyle.js，并同步 tests/rainStyle.test.mjs。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:34"]	2026-12-23T12:07:13.241Z	skby2-memory-import	\N	\N	\N	\N
item_6e49c85dbff74cb5a71867761236b2bc	prj_1a36171822df45cd845e51349a3802e1	other	2026-12-21 DEFAULT_2026122110 / WFF1035_002 / AFF1035U00000000 首值 ~14953.56 的来源：WFF1035_001 出口两河段合计 1859.25 m³/s 已正确写入 data.csv source[1]，模型注入到第 5 通道 AFF1035T（params chan_source=1…	2026-12-21 DEFAULT_2026122110 / WFF1035_002 / AFF1035U00000000 首值 ~14953.56 的来源：WFF1035_001 出口两河段合计 1859.25 m³/s 已正确写入 data.csv source[1]，模型注入到第 5 通道 AFF1035T（params chan_source=1/2 与 bind FINDEX=1 一致）；首步第 5 通道 outlet=916.23、第 4 通道=6.67，但第 6 通道 AFF1035U 却输出 14953.56，QJ 更达到 191079。根因是模型路由上游状态收集 bug：对 upst_inflow>0 且上游为 type4 的通道，共享 R.h/R.q/R.t 未按本通道初始化，沿用上一通道残留状态（skby-cpp/src/route.cpp 约 474-525 行，Java 同步复现）。tmp 中只把第 5 通道 chan_ndx 改为 1，AFF1035U 首值即降为 1871.99（≈1859 源头流）；只改第 6 通道 ndx 无效。仓库 java/RunModel.jar（新）对该单元 outlet 给出 191079，比旧 jar 的 14953 更差。需模型提供方修路由状态初始化，不是 source 数据或上游流量问题。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:33"]	2026-12-23T12:07:13.248Z	skby2-memory-import	\N	\N	\N	\N
item_5fc4ed8032bb4962ad73a2a2bbeec099	prj_1a36171822df45cd845e51349a3802e1	other	2026-12-21 成果 DEFAULT_2026122110 中 WFF1034_002 / AFF1034I00000000 初值异常（2026-12-17 03:00 峰 7096.75 m³/s）的根因：params.csv 的 nchan.chan_source1/2 与 UPSTREAM_SOURCE_BIND.FINDEX 不一致/串列。该…	2026-12-21 成果 DEFAULT_2026122110 中 WFF1034_002 / AFF1034I00000000 初值异常（2026-12-17 03:00 峰 7096.75 m³/s）的根因：params.csv 的 nchan.chan_source1/2 与 UPSTREAM_SOURCE_BIND.FINDEX 不一致/串列。该河段 params 写的是 chan_source=3/4（读 source[2]/[3]，首值 15980.69，来自 WFF1035_002 出口节点 QFF1035V），但 UPSTREAM_SOURCE_BIND 中 AFF1034I00000000 对应 WFF1034_001（FINDEX=1，应读 source[0]/[1]，其节点首值 269.62）；另一河段 AFF1035W00000000 的 params 1/2 与 bind 的 FINDEX=2（WFF1035_002）也正好互换。湖南 315 个单元中 58 个单元、121 条 bind 行存在此类不一致（有的 0/0 等于不收上游、有的错位）。tmp 中按 bind 交换两河段 chan_source 后，AFF1034I 首值从 7096.75 降为 107.66。注意 WFF1035_002 自身从 source 1859 m³/s 放大到 outlet 15976（旧 jar）/106255（仓库 jar），模型路由放大仍需单独查。参数修复须走参数提供方或平台既有 update_chan_source 同步工具，平台计算前应校验 chan_source 与 FINDEX 一致。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:32"]	2026-12-23T12:07:13.255Z	skby2-memory-import	\N	\N	\N	\N
item_81ec0f7bfec24a809130585e4b4e61f9	prj_1a36171822df45cd845e51349a3802e1	data_contract	湖南 hunan 实例 315 个单元目录的 RunModel.jar 存在 3 个版本（2026-12 核查）：197 个为 2025-09-29 旧版 1033743B（sha256 4888512c…），该版本 KroutChanQJ 与 KroutChanwl 输出不一致；63 个与仓库 java/RunModel.jar 一致（2025-10-1…	湖南 hunan 实例 315 个单元目录的 RunModel.jar 存在 3 个版本（2026-12 核查）：197 个为 2025-09-29 旧版 1033743B（sha256 4888512c…），该版本 KroutChanQJ 与 KroutChanwl 输出不一致；63 个与仓库 java/RunModel.jar 一致（2025-10-12，1319217B，3597ab42…）；55 个为 2024-04-19 版（1255092B，d6f32815…）。平台 2026-12-18 前 outlet_reader.read_qcms_columns 优先读 QJ.csv 并把 qcms_QJ 归一为 qcms；用户确认历史口径只读 outlet.csv，现已改为只读 outlet.csv 的 qcms 列、不做任何 QJ 回退（成果河段曲线、上游 source 注入、流量提取、STVS executor 一并改）。旧版 jar 下源项通道所在单元 QJ 可放大数十倍，级联后 DEFAULT_P100 快照出现 NaN 与 1e9~1e133 量级值；WFF1220_001 的 AFF122012P100000 QJ 峰 7272.58，同次 outlet qcms 峰仅 1069.97。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:31"]	2026-12-23T12:07:13.263Z	skby2-memory-import	\N	\N	\N	\N
item_f7fd8b048c1e4dc88d0405dc0f3b0529	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	模型路由（skby-cpp/src/route.cpp router_execute，约 474-525 行，与 Java RunModel.jar 实测一致）收集上游状态时，对 upst_inflow>0 的通道没有先用本通道 hh/qq/tt 初始化共享数组 R.h/R.q/R.t，通道会继承上一通道的残留状态，且上游状态还有重复累加。用 WFF122…	模型路由（skby-cpp/src/route.cpp router_execute，约 474-525 行，与 Java RunModel.jar 实测一致）收集上游状态时，对 upst_inflow>0 的通道没有先用本通道 hh/qq/tt 初始化共享数组 R.h/R.q/R.t，通道会继承上一通道的残留状态，且上游状态还有重复累加。用 WFF1220_001 合成验证：全降雨=0、全 source=0 时 AFF122012P100000 仍算出峰 1197.22 m³/s；仅把 source[2]=100 注入与该河段无拓扑路径的 46 号通道，其峰变成 101.39（仍无雨）。这是 DEFAULT_P100 等结果异常放大的模型侧根因之一，需模型提供方修 Java 源并同步 C++ 参考实现。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:29"]	2026-12-23T12:07:13.272Z	skby2-memory-import	\N	\N	\N	\N
item_409c300cdcc547d5b24f007a658ba3fd	prj_1a36171822df45cd845e51349a3802e1	scope	2026-12-18 用户确认：新疆离线雨水情方案已部署到黄委 arm 服务器并测试通过（C30 202608100800 / J1115 202604200800 两个场次，兵团数据 + db+sqlite）；当前阶段完成。后续只等黄委自己的数据齐备后再换数据源/站表。	2026-12-18 用户确认：新疆离线雨水情方案已部署到黄委 arm 服务器并测试通过（C30 202608100800 / J1115 202604200800 两个场次，兵团数据 + db+sqlite）；当前阶段完成。后续只等黄委自己的数据齐备后再换数据源/站表。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:27"]	2026-12-23T12:07:13.279Z	skby2-memory-import	\N	\N	\N	\N
item_e372a229c7e4434e8393f91e009bb326	prj_1a36171822df45cd845e51349a3802e1	business_rule	calc_unit 出向依赖：只有 4 个文件碰外部：db_access.py → db_provider（唯一 DB 出口）；field_policy.py → utils.db_helpers.get_config_root；calc_unit_model.py → utils.db_helpers.get_calc_unit_dir（仅 1 处，在方…	calc_unit 出向依赖：只有 4 个文件碰外部：db_access.py → db_provider（唯一 DB 出口）；field_policy.py → utils.db_helpers.get_config_root；calc_unit_model.py → utils.db_helpers.get_calc_unit_dir（仅 1 处，在方法内）；event_package.py → db_provider + utils.precip_adapter（已不再走 simu.rainfall_loader）——已知技术债。其余文件只依赖标准库 + jinja2 + sqlalchemy + logger。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:25"]	2026-12-23T12:07:13.295Z	skby2-memory-import	\N	\N	\N	\N
item_e5eee4b081534219a7aed535ea547a77	prj_1a36171822df45cd845e51349a3802e1	business_rule	calc_unit 已知技术债：event_package.py 仍违反边界约定 1（Java/subprocess 在导出包根直接执行 RunModel.jar）和 2（直接 import db_provider 读取 WATA_BIND / CALC_UNIT_B）；已不再调用 simu.rainfall_loader._ensure_precip_d…	calc_unit 已知技术债：event_package.py 仍违反边界约定 1（Java/subprocess 在导出包根直接执行 RunModel.jar）和 2（直接 import db_provider 读取 WATA_BIND / CALC_UNIT_B）；已不再调用 simu.rainfall_loader._ensure_precip_dm_engine，场次站表/雨量/水文改经 precip-py HTTP（离线 sqlite 也走这条）。豁免理由见 calc_unit/tests/test_boundaries.py 的 _KNOWN_DEBT；新增豁免必须写明理由。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:24"]	2026-12-23T12:07:13.303Z	skby2-memory-import	\N	\N	\N	\N
item_4e4d1eaad52c48099d2222fe340303c4	prj_1a36171822df45cd845e51349a3802e1	interface	stThirdApi 可用入口 10.4.241.124:8918（前缀 /stThirdApi；登录 /jwtLoginDo.do），PDF 中的 10.4.234.124 不可达。但 /stStbprpB.json 站表主要是黄河流域（河南/甘肃/宁夏/山西/陕西/内蒙古/山东/青海等），addvcd=65 的新疆站仅 50 条（48 条有坐标，全部 …	stThirdApi 可用入口 10.4.241.124:8918（前缀 /stThirdApi；登录 /jwtLoginDo.do），PDF 中的 10.4.234.124 不可达。但 /stStbprpB.json 站表主要是黄河流域（河南/甘肃/宁夏/山西/陕西/内蒙古/山东/青海等），addvcd=65 的新疆站仅 50 条（48 条有坐标，全部 RR 水库）；不能当新疆雨量站表。precip-py 的 stapi 模式（token 登录+分页）仍保留，但新疆黄委离线方案已改走 db+sqlite。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:23"]	2026-12-23T12:07:13.312Z	skby2-memory-import	\N	\N	\N	\N
item_ba26839ae1cc4113b36906e521d59233	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	server-py 场次包/场次导出已去掉直连达梦：calc_unit/event_package.py 与 routers/data_io.py 的站表、雨量、水文都经 precip-py（fetch_stations / fetch_rainfall(..., stcds=...) / flow-timeseries）；离线 sqlite 模式下可正常…	server-py 场次包/场次导出已去掉直连达梦：calc_unit/event_package.py 与 routers/data_io.py 的站表、雨量、水文都经 precip-py（fetch_stations / fetch_rainfall(..., stcds=...) / flow-timeseries）；离线 sqlite 模式下可正常导出场次包并实跑 Java。simu/rainfall_loader._ensure_precip_dm_engine 目前只剩定义、无调用。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:22"]	2026-12-23T12:07:13.320Z	skby2-memory-import	\N	\N	\N	\N
item_8dd7b42548a54ecba4098edf365bf13c	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	precip-py 离线 sqlite 配置：precip.json 里 data_source={mode:'db', db_engine:'sqlite'}，并加 db_sqlite={type:'sqlite', path:'water/xj_water_offline.db'}（path 相对 SKBY2_DATA_ROOT）。db+sqlite …	precip-py 离线 sqlite 配置：precip.json 里 data_source={mode:'db', db_engine:'sqlite'}，并加 db_sqlite={type:'sqlite', path:'water/xj_water_offline.db'}（path 相对 SKBY2_DATA_ROOT）。db+sqlite 模式下站表、雨量、河道都读 db_sqlite（站表不再读 server 主库）；接口不变。db_engine 白名单 dm/mysql/sqlite；该模式不需要 db_dm/db_mysql/st_api/stations 段。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:21"]	2026-12-23T12:07:13.329Z	skby2-memory-import	\N	\N	\N	\N
item_e1cb7f3034314b25907e88b546a0c24f	prj_1a36171822df45cd845e51349a3802e1	data_contract	当前离线雨水情库 data/water/xj_water_offline.db 的场次与站表口径：C30 202608100800（2026-08-10 08:00~08-14 08:00）和 J1115 202604200800（2026-04-20 08:00~04-21 08:00）；站表按兵团口径 ST_STBPRP_BT66_B 3349 + 达…	当前离线雨水情库 data/water/xj_water_offline.db 的场次与站表口径：C30 202608100800（2026-08-10 08:00~08-14 08:00）和 J1115 202604200800（2026-04-20 08:00~04-21 08:00）；站表按兵团口径 ST_STBPRP_BT66_B 3349 + 达梦 addvcd 66 段 30 = 3379（全部 ZZZ=0），雨量/河道来自兵团达梦 RWDB_XJ；--station-scope local 可重建全新疆口径（9605 站）。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:20"]	2026-12-23T12:07:13.337Z	skby2-memory-import	\N	\N	\N	\N
item_42e8c7d4c9db42c9999fb5726a941d85	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	新疆黄委离线取数方案（2026-12）：从兵团达梦挑 2 个降雨场次抽成 sqlite3 雨水情库（ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R），precip-py 用 data_source.mode='db' + db_engine='sqlite' 读取；窗口为场次 BTM/ETM 前后各 3 天（与场次可运行包 WIN…	新疆黄委离线取数方案（2026-12）：从兵团达梦挑 2 个降雨场次抽成 sqlite3 雨水情库（ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R），precip-py 用 data_source.mode='db' + db_engine='sqlite' 读取；窗口为场次 BTM/ETM 前后各 3 天（与场次可运行包 WINDOW_DAYS=3 一致）；不再依赖达梦/PPNT/第三方接口。建库脚本 server-py/scripts/build_offline_water_db.py，支持 --event-id、--margin-days、--station-scope bt66|local、--force。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:19"]	2026-12-23T12:07:13.345Z	skby2-memory-import	\N	\N	\N	\N
item_a1546916ff7c408abbf438d461f5486e	prj_1a36171822df45cd845e51349a3802e1	scope	黄委 arm 服务器部署目录：/usr/local/TzxProject/Svrs/SKBY（server-py / precip-py / www / data / docker 同级），容器名 skby2；完整升级包不包含 data/config，因此不会覆盖服务器现有配置。	黄委 arm 服务器部署目录：/usr/local/TzxProject/Svrs/SKBY（server-py / precip-py / www / data / docker 同级），容器名 skby2；完整升级包不包含 data/config，因此不会覆盖服务器现有配置。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:18"]	2026-12-23T12:07:13.353Z	skby2-memory-import	\N	\N	\N	\N
item_f8cb31d0afa04a3ca111a0ff4bb020c9	prj_1a36171822df45cd845e51349a3802e1	scope	新疆项目平台有三套部署：兵团 / 自治区 / 黄委。达梦数据库 192.168.0.156:5237（schema RWDB_XJ）是兵团的库；aarch64 的 arm 机器是黄委的部署。黄委自己的雨量数据还不齐全；当前阶段性方案是在黄委服务器先用兵团数据（离线 sqlite 雨水情库）让黄委用户熟悉平台，黄委数据齐全后再换数据源/站表。	新疆项目平台有三套部署：兵团 / 自治区 / 黄委。达梦数据库 192.168.0.156:5237（schema RWDB_XJ）是兵团的库；aarch64 的 arm 机器是黄委的部署。黄委自己的雨量数据还不齐全；当前阶段性方案是在黄委服务器先用兵团数据（离线 sqlite 雨水情库）让黄委用户熟悉平台，黄委数据齐全后再换数据源/站表。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:17"]	2026-12-23T12:07:13.360Z	skby2-memory-import	\N	\N	\N	\N
item_8011e7ae517f4b00a12fc70b2f831467	prj_1a36171822df45cd845e51349a3802e1	architecture_decision	skby-cpp 与 RunModel.jar 的计算结果经过抽样对比一致（2026-12-18：从 data_hn43/snapshoot 13 个场景/224 个单元中随机抽 30 个单元，对比 Java 成果 120 个文件、约 260 万数值单元，数值差异 0），可用于核实模型计算问题。说明见 docs/model-guide.md §5、§6；验…	skby-cpp 与 RunModel.jar 的计算结果经过抽样对比一致（2026-12-18：从 data_hn43/snapshoot 13 个场景/224 个单元中随机抽 30 个单元，对比 Java 成果 120 个文件、约 260 万数值单元，数值差异 0），可用于核实模型计算问题。说明见 docs/model-guide.md §5、§6；验证脚本/结果在 tmp/skby_cpp_verify/。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:15"]	2026-12-23T12:07:13.369Z	skby2-memory-import	\N	\N	\N	\N
item_61ef6880a87340d7b2f5fd8fd80a0d0a	prj_1a36171822df45cd845e51349a3802e1	business_rule	calc_unit 提交纪律依据：实测触及 calc_unit 的 79 次提交中，53 次（67%）与外部文件混在一起；最重一例是纯文档提交（docs: 删除全部 ADR）扫改了 8 个 calc_unit 源文件。	calc_unit 提交纪律依据：实测触及 calc_unit 的 79 次提交中，53 次（67%）与外部文件混在一起；最重一例是纯文档提交（docs: 删除全部 ADR）扫改了 8 个 calc_unit 源文件。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:12"]	2026-12-23T12:07:13.377Z	skby2-memory-import	\N	\N	\N	\N
item_c8d82f87816542738058814efb903a8c	prj_1a36171822df45cd845e51349a3802e1	business_rule	calc_unit 测试相关：非库代码（不参与边界扫描）为 test.py（模块自测入口脚本）和 tests/（测试）。历史：test_boundaries.py 曾因 _BASE 少算一层目录而长期空转：_CALC 指向不存在的 calc_unit/calc_unit，_calc_files() 恒返回空列表，4 个断言全部假绿，边界契约从未真正生效；现…	calc_unit 测试相关：非库代码（不参与边界扫描）为 test.py（模块自测入口脚本）和 tests/（测试）。历史：test_boundaries.py 曾因 _BASE 少算一层目录而长期空转：_CALC 指向不存在的 calc_unit/calc_unit，_calc_files() 恒返回空列表，4 个断言全部假绿，边界契约从未真正生效；现已修正，并新增 test_scan_actually_covers_sources 元测试。教训：改完边界测试后，注入一个越界再跑确认能报红。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:11"]	2026-12-23T12:07:13.384Z	skby2-memory-import	\N	\N	\N	\N
item_75f1e9188bca46eab8ca7eed2658a9b3	prj_1a36171822df45cd845e51349a3802e1	data_contract	www 目录结构：src/api/ 接口封装（按域拆分，类型写入 types.ts）；src/components/ 通用组件（一文件一组件，大驼峰）；src/composables/ 组合式函数 useXxx.ts；src/lib/ 纯函数与常量（不依赖 Vue，可单测）；src/router/ 路由；src/stores/ Pinia（按域）；src/…	www 目录结构：src/api/ 接口封装（按域拆分，类型写入 types.ts）；src/components/ 通用组件（一文件一组件，大驼峰）；src/composables/ 组合式函数 useXxx.ts；src/lib/ 纯函数与常量（不依赖 Vue，可单测）；src/router/ 路由；src/stores/ Pinia（按域）；src/styles/ 全局样式 + 生成的 tokens.generated.css；src/views/<域>/ 页面；tokens/ 设计令牌源（DTCG JSON）与构建脚本；静态资源放 public/（不打包）或 src/assets/（参与构建）。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:8"]	2026-12-23T12:07:13.391Z	skby2-memory-import	\N	\N	\N	\N
item_7b069b0f267144319bbffdb29123d996	prj_1a36171822df45cd845e51349a3802e1	business_rule	本地容器启动 / 重启 / 验证（Windows 本机 Docker Desktop）：	本地容器启动 / 重启 / 验证（Windows 本机 Docker Desktop）：\n\n启动（镜像已存在）：\ndocker start skby2\ndocker start skby-hn43\n# 或：cd D:\\work\\skby2\\docker\n#     docker compose up -d\n#     docker compose -f docker-compose.hn43.yml up -d\n\n重启（只改 server-py / precip-py / 配置）：\ndocker restart skby2\ndocker restart skby-hn43\n# 或：\n# cd D:\\work\\skby2\\docker\n# docker compose restart\n# docker compose -f docker-compose.hn43.yml restart\n\n只改前端：\ncd D:\\work\\skby2\\www\nnpm run build\n# www 已挂到 /skby/www，不用重启容器；浏览器 Ctrl+F5 强刷\n\n首次 / Dockerfile 或依赖变化：\ncd D:\\work\\skby2\\docker\ndocker compose up -d --build\ndocker compose -f docker-compose.hn43.yml up -d --force-recreate\n\n验证：\ndocker ps --filter name=skby2 --format "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}"\ndocker logs --tail 100 skby2\ncurl.exe -s -w "`nHTTP %{http_code}`n" http://127.0.0.1:18888/api/skby/health\ncurl.exe -s -o NUL -w "HTTP %{http_code}`n" http://127.0.0.1:18888/skby/\ncurl.exe -s -w "`nHTTP %{http_code}`n" http://127.0.0.1:14388/api/skby/health	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:7"]	2026-12-23T12:07:13.398Z	skby2-memory-import	\N	\N	\N	\N
item_3e4e5ba9722c423db94f99865bcdec19	prj_1a36171822df45cd845e51349a3802e1	data_contract	数据路径：SKBY2_DATA_ROOT 切换实例：D:\\work\\skby2\\data（新疆）/ data_hn43（湖南）；总信息库 <SKBY2_DATA_ROOT>/skby2.db（可能有冗余记录）；每个计算单元 <SKBY2_DATA_ROOT>/projects/<TYPE>/<UNITCD>/<UNITCD>.db；docs/databas…	数据路径：SKBY2_DATA_ROOT 切换实例：D:\\work\\skby2\\data（新疆）/ data_hn43（湖南）；总信息库 <SKBY2_DATA_ROOT>/skby2.db（可能有冗余记录）；每个计算单元 <SKBY2_DATA_ROOT>/projects/<TYPE>/<UNITCD>/<UNITCD>.db；docs/database-schema.md 中数据库定义不完全。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:6"]	2026-12-23T12:07:13.405Z	skby2-memory-import	\N	\N	\N	\N
item_bdc399d36ac74b55ac4a32f02f3aa099	prj_1a36171822df45cd845e51349a3802e1	scope	原平台支持新疆 / 湖南两处实例：新疆 skby2（容器 skby2，端口 18888，挂 D:\\work\\skby2\\data）；湖南 hn43（容器 skby-hn43，端口 14388，挂 data_hn43）。两实例共用镜像 skby2-backend:latest，代码 / 数据 / 前端都是 bind mount；容器内 SKBY2_DATA_…	原平台支持新疆 / 湖南两处实例：新疆 skby2（容器 skby2，端口 18888，挂 D:\\work\\skby2\\data）；湖南 hn43（容器 skby-hn43，端口 14388，挂 data_hn43）。两实例共用镜像 skby2-backend:latest，代码 / 数据 / 前端都是 bind mount；容器内 SKBY2_DATA_ROOT=/skby/data；只发布 server-py（18888 / 14388），precip-py 的 18887 仅容器内使用。	project	时空变源模型	topic	proposed	\N	\N	[]	["memory:5"]	2026-12-23T12:07:13.414Z	skby2-memory-import	\N	\N	\N	\N
item_1ab12d3cb3134580a93e4aa16207556d	prj_1a36171822df45cd845e51349a3802e1	capability	时空变源模型是什么：OMS3/PRMS 体系的分布式水文模型，按 HRU 产流 + 河道汇流计算	时空变源模型（SKBY）是 OMS3 / PRMS 体系的分布式水文模型，按「HRU（水文响应单元）产流 → 坡面汇流 → 河道汇流」逐时间步计算。\n\n两个实现：\n- 原 Java 版：java/RunModel.jar，模型类 model.SKBYModel（生产在用）。\n- C++ 参考实现：skby-cpp/，逐行重写 model.SKBYModel，只读 params.csv 和 data.csv，不读 OMS3 的 .groovy。\n\n输入（每个计算单元两个文件）：\n- <case_dir>/data/params.csv：参数、拓扑、维度（@P 标量、@T 表）。\n- <case_dir>/data/data.csv：逐时间步驱动数据（date_format/date_start/date_end + precip[]/runoff/source/resObs 等列组）。\n\n输出（<case_dir>/out/<unit>/out/ 或 output/<sim name>/out/）：\n- outlet.csv（主输出）、stateVariable.csv、QJ.csv、out.csv。\n\n单位约定：流量 m³/s，降雨/产流深度 mm（模型内部用 cfs/inch，边界已换算）。\n\n来源：docs/model-guide.md、docs/model-rainfall-routing-output.md	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-guide.md","docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.604Z	skby2-knowledge-import	\N	\N	\N	\N
item_4b941855551f4054a34711b456784124	prj_1a36171822df45cd845e51349a3802e1	data_contract	计算流程：Model::step() 按固定顺序调用 19 个组件（obs → temp1sta → … → sum）	每个数据行按固定顺序调用组件（core.cpp）：\n\nobs → temp1sta → basin → precip → soilparameter → soltab → ccsolrad → potethamon → intcp → dprst → gartoinfil → soilzone → hrusum → ofplroute → gwflow → kroutchanwl → kroutchanqj → strmflowwl → hru_out → sum\n\n对应源码：\n- core.cpp：configure/init/step/run、时间步驱动、输出写入\n- land.cpp：陆面阶段（obs/temp1sta/basin/precip/soilparameter/soltab/ccsolrad/potethamon/intcp/dprst）\n- garto.cpp：gartoinfil（GartoInfil_mixed 入渗）\n- soilzone.cpp：soilzone（土壤层、重力水库、优先流）\n- ofpl.cpp：ofplroute（坡面汇流）\n- route.cpp：gwflow/kroutchanwl/kroutchanqj/strmflowwl/hrusum/hru_out/sum（河道汇流）\n- params.cpp / data.cpp：两个输入文件解析\n\n时间步：每行 route_on == 0 用 deltim_init（缺省 24.0 小时），否则用 deltim_storm（缺省 1.0 小时）；内部换算成秒。\n\n来源：docs/model-guide.md §3	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-guide.md","skby-cpp/src/core.cpp"]	2026-12-24T02:44:51.617Z	skby2-knowledge-import	\N	\N	\N	\N
item_56891b522c4348a0a3acca10b11cee0d	prj_1a36171822df45cd845e51349a3802e1	data_contract	河道类型 chan_type 速查：1/3/4/5/7/8/9/10/12/51/52 各自的行为与关键参数	模型按 params.csv 的 @T,nchan 中 chan_type 字段选择每条河道的汇流方式：\n\n| chan_type | 行为 | 关键参数 |\n|---|---|---|\n| 1 | 矩形断面运动波 | 用坡度、糙率、宽度推 alpha |\n| 3 | 三角形断面运动波 | 用坡度、糙率、左右岸比例推 alpha |\n| 4 | 自定义运动波 | 直接用 chan_alpha、chan_cmp |\n| 5 | 滞时算法 | 带壤中流/地下水相关项 |\n| 7 | 源节点 | 直接输出 source[] + chan_q_init，不参与河道演算 |\n| 8 | 线性水库 | 死库容/最大库容/线性出流：res_low/res_up/res_k1/res_k2 |\n| 9 | 线性水库（指数衰减） | res_k |\n| 10 | 多段线性/自定义水库 | res_low/res_mid/res_mid1/res_up/res_k2..k5 |\n| 11 | 表驱动水库 | 需要 h1/w1/h2/o2 表；仓库数据未使用 |\n| 12 | 指定出流 | 直接用 data.csv 的 resObs[] + chan_resObs，不参与汇流 |\n| 45/451/452 | 运动波 + 滞时/水库组合 | 实现里有，当前仓库基本不用 |\n| 51 | 纯滞时 | 只按 Lag 平移入流，最简单的滞时型（湖南已统一改 51） |\n| 52 | 滞时 + 地下水项 | 直接接入上游 q_chan |\n\n来源：docs/model-guide.md §3.1、docs/model-rainfall-routing-output.md §5.6	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-guide.md","docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.626Z	skby2-knowledge-import	\N	\N	\N	\N
item_fca269b52cd64ca4805cf0608b7ebf5d	prj_1a36171822df45cd845e51349a3802e1	data_contract	项目根目录结构：server-py（后端）/ www（前端）/ precip-py（雨量服务）/ data（数据）/ skby-cpp（C++ 模型）	skby2 仓库根目录：\n\n- server-py/：FastAPI 后端。routers/（22 个路由文件）、calc_unit/（模型计算包）、simu/（全域模拟）、scenario/（情景体系）、verify/（数据诊断）、simu_task/（模拟任务）、db_provider/（数据库访问层）、dem_processing/、ai/、utils/、main.py（入口）。\n- www/：Vue3 + Mapbox 前端。src/components/（45+，含 map/event/simulation/data/params/result/shared）、src/api/、src/views/、src/store/、dist/（构建产物，已挂载进容器）。\n- precip-py/：独立雨量服务（容器内 18887，只容器内使用）。\n- prepare-py/：数据预处理脚本。\n- skby-cpp/：C++ 参考实现（与 Java 结果逐值一致）。\n- java/：RunModel.jar、groovy-all-2.4.5.jar 等 Java 侧产物。\n- data/：数据根（见「计算单元数据目录」条目）。\n- config/：配置文件。\n- docs/：设计文档（model-guide / model-theory / data-organization / data-relationships / params-csv-reference / database-schema 等）。\n\n容器：新疆 skby2（18888，挂 data）、湖南 skby-hn43（14388，挂 data_hn43）。\n\n来源：docs/data-organization.md §一、本地记忆 #5/#6	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/data-organization.md","memory:5","memory:6"]	2026-12-24T02:44:51.635Z	skby2-knowledge-import	\N	\N	\N	\N
item_b5bdea6577244d2d9ac4bdd24f9cc5c6	prj_1a36171822df45cd845e51349a3802e1	data_contract	计算单元数据目录：data/projects/<UNITCD>/{data,sim,output}/ + RunModel.jar	每个计算单元一个目录：\n\ndata/projects/{UNITCD}/          重点流域（C30 额敏河-九师168团、c31eminhe、c32qiaolabula、c33、c34、J2~J10…）\ndata/fullxj/{UNITCD}/            全疆 320 单元\ndata_hn43/                       湖南实例\n\n单元目录内部：\n- data/params.csv        模型参数（@P 标量、@T 表）\n- data/data.csv          输入数据（逐时间步驱动）\n- data/data_sc{N}.csv    情景版输入数据\n- data/bak/              参数备份\n- sim/{UNITCD}.groovy    OMS3 运行脚本\n- output/outlet.csv      计算结果（另有 stateVariable/QJ/out）\n- output_sc{N}/          情景版计算结果\n- RunModel.jar           Java 模型（全疆单元另有 groovy-all-2.4.5.jar）\n- history/               历史归档\n\nSKBY2_DATA_ROOT 环境变量切换实例：D:\\work\\skby2\\data（新疆）/ data_hn43（湖南）。\n总信息库 <SKBY2_DATA_ROOT>/skby2.db（可能有冗余记录）；每个计算单元 <SKBY2_DATA_ROOT>/projects/<TYPE>/<UNITCD>/<UNITCD>.db。\n\n来源：docs/data-organization.md §四、本地记忆 #6	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/data-organization.md","memory:6"]	2026-12-24T02:44:51.644Z	skby2-knowledge-import	\N	\N	\N	\N
item_2aee286e7b14482d931878d254edb38c	prj_1a36171822df45cd845e51349a3802e1	business_rule	RunModel.jar 怎么跑：运行目录放 jar + groovy + sim/*.groovy + data/，用 java -jar RunModel.jar <name> OFF	运行目录（<run_dir>）需要：\n\n  <run_dir>/\n  ├── RunModel.jar\n  ├── groovy-all-2.4.5.jar     （RunModel.jar 的 Class-Path 会加载同目录的它，两者必须放一起）\n  ├── sim/\n  │   └── <name>.groovy        运行脚本（文件名用于启动时定位）\n  ├── data/\n  │   ├── params.csv           参数、拓扑、维度\n  │   └── data.csv             逐时间步驱动数据\n  └── output/                  运行结果（自动创建）\n\n运行命令（在 <run_dir> 下执行，<name> 与 sim/<name>.groovy 的文件名一致、去掉 .groovy）：\n\n  java --add-opens java.base/java.lang=ALL-UNNAMED \\\n       --add-opens java.base/java.util=ALL-UNNAMED \\\n       -jar RunModel.jar <name> OFF\n\n要点：\n- 第二个参数 OFF 按原样传给运行入口即可。\n- Java 8 不需要 --add-opens；Java 9 及以上建议保留。\n- 程序按 sim/<name>.groovy 查脚本，不要把 .groovy 移到别的目录。\n- 输出目录名由 groovy 里 sim(name:"...") 的 name 决定（不是脚本文件名）；建议两者保持一致。\n\n来源：docs/model-rainfall-routing-output.md §1.2/§1.3	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.652Z	skby2-knowledge-import	\N	\N	\N	\N
item_c89600c84006485e831893fb16db8c86	prj_1a36171822df45cd845e51349a3802e1	business_rule	groovy 脚本要点：sim(name) 决定输出目录，parameter/inputFile/outFile 决定读写哪些文件	最小模板：\n\nimport static oms3.SimBuilder.instance as OMS3\n\nOMS3.sim(name:"test", sanitychecks:false) {\n    outputstrategy(dir:"output", scheme:SIMPLE)\n\n    model(classname:"model.SKBYModel") {\n        parameter(file:"data/params.csv") {\n            inputFile "data/data.csv"\n            outFile "out.csv"\n            sumFile "basinsum.csv"\n\n            startTime "2026-12-13 14:00"\n            endTime "2026-12-23 14:00"\n\n            deltim_init 24.0\n            deltim_storm 1.0\n            issoilparam 0\n            IsQJ 1\n        }\n    }\n}\n\n要点：\n- sim 的 name 决定输出子目录 output/<name>/out/；脚本文件名只用于启动时定位。\n- parameter(file:...) 指向 params.csv；inputFile 指向 data.csv。\n- startTime / endTime 要与 data.csv 的 date_start / date_end 对应。\n- deltim_init（非暴雨步长，小时）、deltim_storm（暴雨步长，小时）控制时间步；groovy 与 params.csv 中同名参数建议保持一致。\n- output(...) 决定输出哪些列、写哪个文件；outlet.csv / stateVariable.csv / QJ.csv 就是靠这里生成的。\n\n来源：docs/model-rainfall-routing-output.md §1.2	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.660Z	skby2-knowledge-import	\N	\N	\N	\N
item_cea5e02c8f2f48f18e152cca5a43086b	prj_1a36171822df45cd845e51349a3802e1	business_rule	输出位置与成功判断：output/<sim name>/out/ 下四个文件，空文件也算失败	运行后结果在（子目录名是 groovy 里 sim(name:...) 的 name）：\n\n  <run_dir>/output/<sim name>/out/\n  ├── outlet.csv\n  ├── stateVariable.csv\n  ├── QJ.csv\n  └── out.csv\n\n成功判断：\n- 先确认四个文件存在，且 outlet.csv 不为 0 字节。\n- 四个文件来自 groovy 模板的三个 output(...) 声明和 outFile；删掉某个 output(...)，对应文件就不会生成。\n- 运行日志里出现 Exception/Throwable 或文件为空时，即使进程退出码为 0 也算失败（模型异常可能被吞掉，只留下空文件或缺失文件）。\n- 日志中的 WARNING No Input for 'xxx' 是可选输入未提供的提示，不一定是错误；但若对应参数被参数表引用，需要检查。\n\n来源：docs/model-rainfall-routing-output.md §1.4	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.667Z	skby2-knowledge-import	\N	\N	\N	\N
item_d4d1e7c5ac54470596bb75829f197331	prj_1a36171822df45cd845e51349a3802e1	business_rule	上下游串联：先区分三类来水（本单元降雨产流 / 单元内 upst_inflow / 外部 source[]）	三类来水，进入方式不同，不能混：\n\n| 来水类型 | 进入方式 | 配置在哪里 | 是否占用 data.csv 的 source[] |\n|---|---|---|---|\n| 本单元降雨产流 | HRU → 坡面汇流 → 河道侧向入流 | hru_psta、ofp_hru、lat_inflow | 否 |\n| 同一计算单元内部的河道来水 | 上游河道出流进入下游河道 | params.csv 的 upst_inflow1..10 | 否 |\n| 计算单元外部来水（其他单元/外部注入） | 从接水节点注入本单元 | data.csv 的 source[] + 接水河段的 chan_source1/2 | 是 |\n\n要点：\n- 内部河段流量（A 河道流到 B 河道）只用 upst_inflow* 连接，不要写进 source[]；否则会和内部汇流重复计算。\n- 计算单元外部来水才使用 source[] + chan_source1/2。每个计算单元可以有 0～N 个可以接上游来水的节点（接水节点），这些节点需要在 data.csv 中暴露为 source[] 列。\n- 一个单元没有外部来水时，可以不设接水节点，chan_source1/2 保持 0。\n\n来源：docs/model-rainfall-routing-output.md §4.1	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.676Z	skby2-knowledge-import	\N	\N	\N	\N
item_bd35391aae8c44189c20664c9b8cfbe7	prj_1a36171822df45cd845e51349a3802e1	business_rule	接水节点与 source[] 列布局：每个节点占 2 列，chan_source 是 1 基、source[] 是 0 基	接水节点在模型里没有单独的节点表：它体现为 @T,nchan 中的一条接水河段行，以及该行的 chan_source1/2。\n\n列布局（每个节点固定占 2 列，按节点顺序两两排列，下标 0 基）：\n  第 k 个接水节点（k 从 0 起）：\n    source[2k]      第一路来水（或合并后的来水）\n    source[2k+1]    第二路来水（简化用法可恒为 0）\n\n例：3 个接水节点 → data.csv 要有 source[0]..source[5]。\n\n绑定换算（注意 1 基/0 基）：\n  data.csv 列号是 0 基；params.csv 的 chan_source1/2 是 1 基：\n    第 k 个节点：chan_source1 = 2k + 1（读 source[2k]）\n                chan_source2 = 2k + 2（读 source[2k+1]）\n\n简化约定（推荐）：全部合并为一路 —— source[2k] = Q(t)（多支流逐时刻相加），source[2k+1] = 0，chan_source1 = 2k+1，chan_source2 = 0。\n\n硬限制：每条河道行只有 chan_source1 和 chan_source2 两个字段，一个接水节点最多读取两列 source[]；超过两路必须先合并。模型不会自动把多条支流相加，也不做时间轴插值。\n\n来源：docs/model-rainfall-routing-output.md §4.2	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.683Z	skby2-knowledge-import	\N	\N	\N	\N
item_819cbc77ceee4ac3b3ed3e4f619e4d24	prj_1a36171822df45cd845e51349a3802e1	business_rule	upst_inflow* 规则：1 基行号、上游行必须排在当前行之前、上游 chan_route_time 不大于下游	@T,nchan 每行的 upst_inflow1..10 是上游河道的 1 基行号，0 表示无上游；模型最多读 10 列。\n\n示例：\n  行号  rvcd   chan_type  upst_inflow1  upst_inflow2  lat_inflow\n   1    A001   4          0             0             1\n   2    A002   4          1             0             2\n   3    A003   12         2             0             3\n第 2 行 A002 的上游是第 1 行 A001；第 3 行 A003 的上游是第 2 行 A002。\n\n关键规则：\n- 模型按 j = 0..nchan-1 顺序执行，所以上游行必须排在当前行之前；模型不做拓扑排序，也不检查 upst_inflow 是否成环。若上游写在后面，当前行读到的是上游上一时段的值。\n- 多个上游时，上游出流按各自子步加权合并到当前河道的入流。\n- 上游 chan_route_time（分钟）必须不大于下游的 chan_route_time，否则模型抛错。\n- 河道内部子步数 ndels = round(dt_min / chan_route_time)；chan_ndx 是内部离散段数（不是下游编号，nxs = chan_ndx + 1，dx = 河长 / chan_ndx）。\n- 最后一个河道的 qcms[nchan-1] 即流域出口流量。\n\n来源：docs/model-rainfall-routing-output.md §4.3、§2	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.691Z	skby2-knowledge-import	\N	\N	\N	\N
item_2d9c5f482b704c4d892e9ec58968f784	prj_1a36171822df45cd845e51349a3802e1	business_rule	降雨怎么绑定：每个 HRU 用中心点找最近雨量站，hru_psta = precip 列号 + 1	模型本身不做空间插值：每个 HRU 只读取 data.csv 中一列 precip[]。所以先要决定每个 HRU 用哪个雨量站。\n\n一般做法：\n1. 每个 WATA（小流域，对应一个 HRU）取中心点坐标，与各雨量站坐标算距离（如 Haversine），绑定最近的雨量站。\n2. 一个雨量站可被多个 WATA 共用；也可按业务改用面雨量或人工绑定，但最终都要落到「一个 HRU 对应一个 precip[] 列号」。\n3. 对实际用到的雨量站去重后按顺序排成 data.csv 的 precip[0], precip[1], …（一列一个站）。\n4. 每个 HRU 的 hru_psta 写成它绑定站对应的 1 基列号：\n     WATA/HRU i 绑定站 st → st 占第 c+1 列 → hru_psta[i] = c + 1\n5. 换站、增删站或调整列顺序时，必须同步更新 precip[] 列和所有 hru_psta；同站 HRU 共用一列，不同站不能共用一个列号。\n6. WATA 中心缺坐标或附近没有站时，需要人工指定或准备兜底站，不能让 hru_psta 指向不存在的列。\n\ndata.csv 的 precip[]：每个站一列，编号从 0 开始；每个时间步的 precip[i] 是该时段降水量 mm（时段总量，不是 mm/h 雨强），时段长度由该行 route_on / deltim_* 决定。\n\nparams.csv 的 hru_psta：@T,nhru 的 hru_psta 是 precip[] 的 1 基列号（hru_psta = k → 读 precip[k-1]）；列数至少要为 max(hru_psta)，否则报 hru_psta index out of range for precip[]。\n\n来源：docs/model-rainfall-routing-output.md §3.1–§3.3	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.699Z	skby2-knowledge-import	\N	\N	\N	\N
item_edd65c44e2f846dda5c0371f7eeb52f6	prj_1a36171822df45cd845e51349a3802e1	business_rule	降雨到河道的完整路径：precip → HRU → 截留/下渗/产流 → 坡面汇流 → lat_inflow → 河道	路径：\n  data.csv precip 列\n    → HRU 降水（hru_psta）\n    → 截留/填洼/下渗/土壤水/产流\n    → 坡面汇流（ofp_hru 把坡面单元映射到 HRU）\n    → 河道侧向入流（lat_inflow 把坡面单元接到河道）\n\n规则：\n- lat_inflow 是 1 基的 @T,nofpl 行号；ofp_hru 是 1 基，把坡面单元映射到 HRU。\n- 坡面汇流时间 ofp_route_time（分钟）必须不大于河道的 chan_route_time，否则模型抛错。\n- lat_inflow = 0 表示该河道没有坡面侧向入流；是否还有上游来水看 upst_inflow*，是否有外部注入看 source[]。\n- 同一河道还会通过 hru_ssres / hru_gwres 接收壤中流、地下水库的侧向排泄。\n- 没有配置 lat_inflow、或 ofp_hru 未接对，降雨产流就进不了河道。\n\n模型对降水的处理：\n1. precip[k-1] 从 mm 转成内部 inch（/25.4）。\n2. 月降水修正：route_on == 1 按降雨乘 strain_adj[HRU][当月]；route_on == 0 时有气温则按 tmax 与 tmax_allsnow 判雨/雪（≤ 按雪乘 snow_adj，> 按雨；无有效气温按雨乘 rain_adj）；当月下标 0..11（1 月为 0）。\n3. 流域面雨量 basin_ppt = Σ(hru_ppt[i] × hru_area[i]) / Σ hru_area[i]；outlet.csv 的 basin_ppt1 单位 mm。\n\n来源：docs/model-rainfall-routing-output.md §3.4/§3.5	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.707Z	skby2-knowledge-import	\N	\N	\N	\N
item_fabfbc66f1df420297a323d610676d2f	prj_1a36171822df45cd845e51349a3802e1	business_rule	指定河段出流/点源：resObs[]+chan_resObs+chan_type=12 替换出流；source[]+chan_source 是外部注入	方式对比：\n\n| 目的 | 需要改什么 | 模型行为 | 是否仍参与河道演算 |\n|---|---|---|---|\n| 让某河段出流严格等于给定过程 | data.csv 写 resObs[]；params 该行 chan_type=12、chan_resObs=k | qcms = resObs[k-1] + chan_q_init | 否，直接替换该河段出流 |\n| 给某河段加外部来水/点源 | 按接水节点在 data.csv 写 source[]；params 该行 chan_source1/2 指向对应列 | source 并入 qin，按 chan_type 演算 | 是 |\n| 源节点（直接给流量） | chan_type=7 + chan_source1/2 | q_chan = source1 + source2 + chan_q_init | 否（自身即出流） |\n| 坡面/降雨产流进入河道 | lat_inflow、ofp_hru、hru_ssres/hru_gwres | 坡面汇流作为侧向入流 | 是 |\n| 恒定基流/初始流量 | chan_q_init | 各时间步叠加常数流量 | 是 |\n| 分洪/取水 | chan_fenhong + data.csv fenhong[] | 从河段流量中扣除 | 视类型而定 |\n\n注意：source[] 单位 m³/s，每行对应 data.csv 一个时间步；chan_source1/2 = 0 表示该列不参与；指向的列号超过 source[] 列数会抛 chan_source data does not exist: source[...]。\n\n来源：docs/model-rainfall-routing-output.md §5	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.715Z	skby2-knowledge-import	\N	\N	\N	\N
item_68e0c26b3a0444b0acc9a4b6b8429a83	prj_1a36171822df45cd845e51349a3802e1	business_rule	结果怎么读：河道流量取 outlet.csv 的 qcms[i]（i = nchan 行号 − 1），出口校核 basin_cfs == qcms[nchan-1]	输出文件（output/<sim name>/out/）：\n- outlet.csv：主输出，逐时间步流量、产流、各河道流量。\n- stateVariable.csv：状态量（土壤水、水库蓄量等）。\n- QJ.csv：区间/源项对比实例。\n- out.csv：率定用的 sim/obs 对比（仅部分行写出）。\n\nCSV 格式：\n  @T, "<sim name>"\n   created_at, "..."\n   date_format, yyyy/MM/dd HH:mm:ss\n  @H, date, basin_ppt1, ...\n   type, Date, Double, ...\n   , 2026/12/13 15:00:00, 10.000201, ...\n- 数据行以空列开头（第一个逗号前为空），日期在第 2 个字段。\n- 按表头列名取值，不要按位置裸取；列名和值可能带前后空格，读取时 strip。\n- 表头后有一行 type 说明，跳过。\n- outlet.csv / stateVariable.csv / QJ.csv 保留 6 位小数；out.csv 为 2 位小数。\n\noutlet.csv 关键列：\n- date：时间\n- basin_ppt1：流域面雨量（mm，面积加权、已乘修正）\n- runoff[0]：data.csv 的实测径流，原样拷贝（无观测为 0）；不是模拟值\n- basin_cfs：流域出口模拟流量，等于 qcms[nchan-1]\n- LitleCon / Delay1..3 / Fast1..3：按 hru_gen_type 1..7 分摊的汇流分量，各项之和约等于 basin_cfs\n- basin_hortonian_mm / basin_dunnian_mm / basin_ssflow_mm / basin_gwflow_mm / basin_actet / basin_infil：产流与蒸散（mm，流域平均）\n- qcms[0..nchan-1]：各河道流量（m³/s），qcms[i] 对应 @T,nchan 第 i+1 行\n- soil_moist_pct[0..nhru-1]：各 HRU 土壤湿度比例（0~1，代码未乘 100）\n- qincms[0..nchan-1]：各河道汇入合计（source 点源项 + 所有 upst_inflow 上游出流）；不含 lat_inflow 坡面侧向入流\n\n读法要点：\n1. 河道成果流量以 qcms[]（和出口 basin_cfs）为准。\n2. 查某条河段：按 params.csv 的 @T,nchan 行序，输出列就是 qcms[行号-1]。\n3. qincms 是汇入项合计，不是「增量产流」，也不是侧向入流。\n4. 出口校核：basin_cfs == qcms[nchan-1]（按输出精度相等）。\n5. 只有 route_on > 0 的行会重新计算汇流；route_on == 0 的行汇流列保持上一时刻值。\n\n来源：docs/model-rainfall-routing-output.md §6	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.723Z	skby2-knowledge-import	\N	\N	\N	\N
item_29e8cac7c55344f593e2db2efd015e2c	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WASRL_B 堰闸站关系表（基本信息类 (Basic Information)）	表：ST_WASRL_B（堰闸站关系表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0004）\n主键：STCD(1)，RLSTCD(2)，RLMRK(3)\n关键字段：STCD、RLSTCD\n字段（4）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段，本表指堰闸水文站测站编码。\n- RLSTCD（关联站码）：C(8) · 主键2 · 关键 —— 与测站编码所代表的堰闸具有关系标志字段所标明的相对位置关系的测站编码。\n- RLMRK（关系标志）：C(1) · 主键3 · 辅助 —— 描述测站与堰闸的上下游关系，关系标志及意义应按表12确定。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0004"]	2026-12-24T03:26:24.525Z	rainwater-db-import	\N	\N	\N	\N
item_902c3446f512492fac151428f6e80a0f	prj_1a36171822df45cd845e51349a3802e1	data_contract	数据库核心表与编码体系：WATA(W)/NODE(Q)/RIVL(A) 三张几何表 + 绑定表	数据库 SKBY_MODEL（192.168.0.7:3306）。\n\n核心表：\n- WATA：小流域/HRU（拓扑字段 ONDCD, IWSCD）\n- WATA_GEO：小流域几何（面 WKB，简化+完整）\n- NODE：汇流节点（NDCD）\n- RIVL：河段（LineString WKB，含 GEOMETRY, RVLEN, RVSLP）\n- ST_STBPRP_B：站点基础信息（PP=雨量, ZQ=水文, ZZ=水位）\n- WATA_BIND：计算单元-流域绑定（五元关系）\n- CALC_UNIT_B：计算单元定义（面 WKB）\n- CALC_UNIT_TYPE_B：计算单元类型\n- CALC_UNIT_UP_DOWN_STREAM_B：全疆单元上下游关系\n\n情景体系表：TZX_EVENT_B（场次）、TZX_SCENARIO_B（情景）、TZX_SCENARIO_UNIT_R（情景-单元关系）。\n\n辅助表：BASIN_L3/L4（三/四级流域）、SKUA（水库水面）、SOIL_TEXTURE、SLTA_PARAM、TZX_RAIN_STORM_PARAM_B、TZX_DESIGN_FLOOD_B。\n\n编码体系：W = WATA（主键 WSCD）、Q = NODE（NDCD）、A = RIVL（RVCD）。\n\n关联关系：\n  WATA.ONDCD → NODE.NDCD（流域出口节点）\n  RIVL.ONDCD → NODE.NDCD（河段关联节点）\n  RIVL.BWSCD → WATA.WSCD（河段所属流域）\n  WATA.IWSCD → WATA.WSCD（上游入流流域）\n  WATA_BIND：（计算单元 ↔ WATA ↔ NODE ↔ RIVL ↔ STATION）\n  CALC_UNIT_UP_DOWN_STREAM_B：（计算单元 ↔ 上游计算单元）\n\n类型标识：CALC_UNIT_B.TYPE = FULLXJ（全疆）/ ZD2025（2025 重点流域）/ 01ZDLY（中小河流）；ST_STBPRP_B.STTP = PP（雨量站）/ ZQ（水文站）/ ZZ（水位站）。\n\n废弃表：WATA_RAIN_BIND（已更名 WATA_BIND）、AUTO_REGION_STATION、WATA_TOPOLOGY（由 IWSCD 替代）。\n\n来源：docs/data-organization.md §二/§三	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/data-organization.md"]	2026-12-24T02:44:51.731Z	skby2-knowledge-import	\N	\N	\N	\N
item_58dd33710660482eb6aaae079a114de0	prj_1a36171822df45cd845e51349a3802e1	business_rule	降雨排查顺序：先查 hru_psta 与 precip[] 列是否对得上，再查 lat_inflow/ofp_hru/chan_type	有雨没流量时按这个顺序查：\n\n1. 每个 WATA/HRU 是否都绑定了雨量站（是否用中心点找了最近站），hru_psta 是否与该站占用的列一致。\n2. data.csv 是否至少有 precip[0]，列数是否覆盖 max(hru_psta)。\n3. hru_psta 是否都在 1..precip列数 内。\n4. route_on 是否在该行写了 1（暴雨步）或 0（日步）。\n5. precip[] 列是否连续、列名是否都是 precip[i]。\n6. 有雨但没流量时，再查 lat_inflow、ofp_hru、chan_type。\n\n模型侧常见报错：\n- hru_psta index out of range for precip[] → precip[] 列数不够\n- chan_source data does not exist: source[...] → chan_source 指向的列超出 source[] 列数\n- 上游 chan_route_time 大于下游 / 坡面 ofp_route_time 大于河道 → 模型抛错\n\n来源：docs/model-rainfall-routing-output.md §3.6	project	时空变源模型	topic	proposed	\N	\N	[]	["docs/model-rainfall-routing-output.md"]	2026-12-24T02:44:51.739Z	skby2-knowledge-import	\N	\N	\N	\N
item_e7e745449c724de1ba9c01b046156fa5	prj_1a36171822df45cd845e51349a3802e1	data_contract	雨水情库是什么：SL323-2011《实时雨水情数据库表结构与标识符》，77 张表分 6 大类	雨水情库 = 水利部标准 SL323-2011《实时雨水情数据库表结构与标识符》（2011-04-12 发布、2011-07-12 实施，替代 SL323-2005，水利行业适用，其他行业可参照）。\n\n覆盖降水、蒸发、河道、水库、闸坝、泵站、潮汐、沙情、冰情、墒情、地下水、水文预报 12 类数据，共 77 张表，分 6 大类：\n\n| 大类 | 分类代码 | 表后缀 | 表数 | 内容 |\n|---|---|---|---|---|\n| 基本信息类 | 001 | B | 15 | 测站基本属性、报送任务、防洪指标、关系曲线等静态信息 |\n| 实时信息类 | 002 | R | 38 | 降水、水位、流量、墒情、地下水等实时监测数据 |\n| 预报信息类 | 003 | F | 7 | 水情、调度、潮位、含沙量、冰情预报成果 |\n| 统计信息类 | 004 | S | 9 | 降水量、水位流量多年均值/极值统计 |\n| 交换信息类 | 005 | E | 3 | 信息交换单位、站点、表单配置 |\n| 字典信息类 | 006 | D | 5 | 表属性、字段属性、枚举代码、行政区划、河流代码 |\n\n来源：README.md（SL323-2011 总索引）	industry	雨水情库	topic	proposed	\N	\N	[]	["material:实时雨水情数据库 SL323-2011 总索引与命名规范"]	2026-12-24T03:08:26.233Z	rainwater-db-import	\N	\N	\N	\N
item_8ca4318075394b679415b78dd0af4cbd	prj_1a36171822df45cd845e51349a3802e1	data_contract	雨水情库命名规范：表标识符 ST_X_X1、表编号 ST_AAA_BBBB、字段不超过 10 字符	表标识符：\n  ST_X_X1\n    │  │  └─ 分类后缀（B/R/F/S/E/D）\n    │  └──── 主体标识（如 STBPRP、PPTN、RIVER、RSVR）\n    └─────── 专业代码（实时雨水情）\n\n表编号：\n  ST_AAA_BBBB\n    │   │    └─ 二级分类码（0001 起）\n    │   └────── 一级分类码（001-006）\n    └────────── 专业代码（实时雨水情）\n\n字段标识符：\n- 不超过 10 个字符\n- 由大写英文字母、数字和下划线组成，首字符为大写英文字母\n- 同一表中统一用英文缩写或汉语拼音，不可混用\n\n字段类型：C(d) 定长字符串 / VC(d) 变长字符串 / N(D[,d]) 数值（总长 D，小数 d）/ T 时间（公元纪年北京时间）。\n空值栏 N = 不允许为空；空白 = 允许为空。主键序号为数字，越小索引优先级越高。\n\n来源：README.md 命名规范	industry	雨水情库	rule	proposed	\N	\N	[]	["material:实时雨水情数据库 SL323-2011 总索引与命名规范"]	2026-12-24T03:08:26.242Z	rainwater-db-import	\N	\N	\N	\N
item_af1c2d592ecb4328ba7fb6f4d454164b	prj_1a36171822df45cd845e51349a3802e1	data_contract	雨水情库核心连接键：全库入口是 STCD（8 位测站编码），实时表复合主键 = (TM, STCD)	实体层级：以 ST_STBPRP_B（测站基本属性表，27 字段，主键 STCD）为核心实体，全库其他表都通过 STCD 连接到它。\n\n- STCD（测站编码）：C(8)，8 位数字 + 大写字母（如 62001300），全库唯一标识，几乎所有查询的入口。\n- TM（时间）：实时信息类表的复合主键第 1 部分，时间在前三站在后，按时间建立索引。\n- 实时信息类主键 = STCD + TM；基本信息类 = STCD + 业务字段；预报信息类 = STCD + 预报标识 + 发生时间；统计信息类 = STCD + 时段；字典信息类 = 自描述主键（TABID/FLID 等）。\n- 其他关键外键：UPSTCD/DOWNSTCD（上下游站码，洪水传播）、RLSTCD（库/堰闸关联站码）、INSTCD（单位代码）、ADDVCD（行政区划码）、ENNMCD（河流名称代码）。\n\n注意：测站基本属性表里 LGTD/LTTD 存的是十进制度，不是度分秒，可直接用于地图展示。\n\n来源：RELATIONSHIPS.md 一/二、CORE4 第 2 节	industry	雨水情库	rule	proposed	\N	\N	[]	["material:实时雨水情数据库 表间关系与数据模型","material:实时雨水情数据库 四核心表精装修（ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R / ST_RSVR_R）"]	2026-12-24T03:08:26.250Z	rainwater-db-import	\N	\N	\N	\N
item_848cbf71a4f4412ea733a43cd118aa31	prj_1a36171822df45cd845e51349a3802e1	business_rule	雨水情库字段重要度 C/I/A/S：C 必选、I 是分析目标、S 可忽略	每张表的字段都标了重要度，查询时优先用 C 和 I 级：\n\n- C 关键：主键、外键、实体标识（STCD、TM、UPSTCD、DOWNSTCD、RLSTCD、INSTCD、TABID、FLID、ADDVCD、ENNMCD）。必须包含在查询和模型里，用于关联与去重。\n- I 重要：核心业务数据（水文要素值）。分析查询的核心目标字段。\n- A 辅助：状态描述、测验方法、特征码。按业务需要选择性使用，辅助判断数据质量。\n- S 系统：MODITIME（时间戳）、COMMENTS（备注）、PHCD（拼音码）、EXKEY（扩展关键字）。不承载业务含义，仅审计追溯时使用，通常可忽略。\n\n来源：AI-CONTEXT.md §3、RELATIONSHIPS.md 三	industry	雨水情库	rule	proposed	\N	\N	[]	["material:实时雨水情数据库 AI 使用指南","material:实时雨水情数据库 表间关系与数据模型"]	2026-12-24T03:08:26.258Z	rainwater-db-import	\N	\N	\N	\N
item_df688fff986a412fb244a1b1e372d200	prj_1a36171822df45cd845e51349a3802e1	data_contract	雨水情库水文要素标准字段：降水 DRP/DYP、河道 Z/Q、水库 RZ/INQ/OQ/W、闸 ELZ/SLZ/OQ、潮位 TL …	要素 → 标准字段标识（跨表通用）：\n\n| 要素 | 字段 | 主要表 |\n|---|---|---|\n| 降水量 | DRP（时段）、DYP（日） | ST_PPTN_R |\n| 河道水位 | Z | ST_RIVER_R、ST_RVFCCH_B |\n| 河道流量 | Q | ST_RIVER_R、ST_RVFCCH_B |\n| 库水位 | RZ | ST_RSVR_R、ST_RSVRFCCH_B、ST_RSVRFSR_B |\n| 入库/出库流量 | INQ / OQ | ST_RSVR_R |\n| 蓄水量 | W | ST_RSVR_R、ST_ZVARL_B |\n| 闸上/闸下水位 | ELZ / SLZ | ST_WAS_R、ST_GATE_R |\n| 过闸流量 | OQ | ST_WAS_R、ST_GATE_R |\n| 潮位 | TL | ST_TIDE_R |\n| 含沙量 | SDR | ST_SED_R |\n| 气温/水温 | AT / WT | ST_TMP_R |\n| 地下水埋深 | DP | ST_GRW_R |\n| 土壤含水量 | SMC1-SMC4 | ST_SOIL_R |\n| 蒸发量 | EV | ST_DAYEV_R |\n| 积雪深度 | SDEP | ST_SNOW_R |\n| 风速/浪高 | WS / WA | ST_WDWV_R |\n\n来源：RELATIONSHIPS.md 三「重要字段 (I) 速查」	industry	雨水情库	rule	proposed	\N	\N	[]	["material:实时雨水情数据库 表间关系与数据模型"]	2026-12-24T03:08:26.266Z	rainwater-db-import	\N	\N	\N	\N
item_26bd459f76ae4849a0a1438f5ee00f6d	prj_1a36171822df45cd845e51349a3802e1	business_rule	雨水情库常用 JOIN 链路：站名/河流、超汛限、超警戞、流域站、洪水传播、水库调度、预报	| 查询目标 | JOIN 链路 |\n|---|---|\n| 测站实时水位 + 站名/河流 | ST_RIVER_R → ST_STBPRP_B (ON STCD) |\n| 水库是否超汛限 | ST_RSVR_R → ST_RSVRFSR_B (ON STCD) |\n| 水位超警戞告警 | ST_RIVER_R → ST_RVFCCH_B (ON STCD) |\n| 某流域站所有实时数据 | 任意实时表 → ST_STBPRP_B (ON STCD + WHERE BSNM=流域) |\n| 洪水传播分析 | ST_FSDR_B → ST_STBPRP_B AS 上游 (ON UPSTCD) + 下游 (ON DOWNSTCD) |\n| 水库调度计算 | ST_RSVR_R + ST_RSVRFCCH_B + ST_RSVRFSR_B + ST_ZVARL_B（全部 ON STCD） |\n| 预报数据展示 | ST_FORECAST_F → ST_FORECASTC_F (ON STCD+方案+时间) → ST_STBPRP_B (ON STCD) |\n| 交换站点信息 | ST_STCD_E → ST_INSTCD_E (ON INSTCD) + ST_STBPRP_B (ON STCD) |\n\n典型查询：\n- 某站当前水位流量：ST_RIVER_R WHERE STCD=? ORDER BY TM DESC\n- 某流域降雨量：ST_PPTN_R JOIN ST_STBPRP_B ON STCD WHERE BSNM=?\n- 某水库入库出库：ST_RSVR_R + ST_RSVRSTRL_B\n\n来源：AI-CONTEXT.md §4、RELATIONSHIPS.md 2.3	industry	雨水情库	rule	proposed	\N	\N	[]	["material:实时雨水情数据库 AI 使用指南","material:实时雨水情数据库 表间关系与数据模型"]	2026-12-24T03:08:26.274Z	rainwater-db-import	\N	\N	\N	\N
item_e34652540feb4482a936e9c724e700c8	prj_1a36171822df45cd845e51349a3802e1	data_contract	雨水情库站类代码 STTP：PP 雨量站 / ZQ 河道水文站 / ZZ 河道水位站 / RR 水库站 / DD 堰闸 …	ST_STBPRP_B.STTP（站类，C(2)）决定这个站该去关联哪张实时表：\n\n| 代码 | 类型 | 关联表 |\n|---|---|---|\n| PP | 雨量站 | ST_PPTN_R |\n| ZQ | 河道水文站（水位+流量） | ST_RIVER_R |\n| ZZ | 河道水位站（只测水位无流量） | ST_RIVER_R |\n| RR | 水库水文站（库水位+出入库） | ST_RSVR_R |\n| DD | 堰闸水文站 | — |\n| TT | 潮位站 | — |\n| MM | 气候站 | — |\n| BB | 蒸发站 | — |\n| SS | 墒情站 | — |\n| ZG | 地下水站 | — |\n| DP | 泵站 | — |\n\n其他枚举：报汛等级 FRGRD（1 中央报汛站 / 2 省级重要报汛站 / 3 一般报汛站）；启用标志 USFL（1 启用、0 停用）。\n\n注意：查「所有河道站」要按 STTP='ZQ' 过滤，不能取全部站。\n\n来源：CORE4 第 2 节	industry	雨水情库	rule	proposed	\N	\N	[]	["material:实时雨水情数据库 四核心表精装修（ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R / ST_RSVR_R）"]	2026-12-24T03:08:26.282Z	rainwater-db-import	\N	\N	\N	\N
item_283aee7b0cd449d584e447695598c7df	prj_1a36171822df45cd845e51349a3802e1	business_rule	接雨水情库的规矩：一律按 SL323-2011 这套表结构，但接入必须先做差异比对（省份常有自选动作）	任何项目要接雨水情库，表结构一律以 SL323-2011 为准（77 张表、STCD 入口、TM 时序、要素字段标识见上述条目）。\n\n接入时必须先做差异比对，不能假设字段名完全一致：\n1. 实际库有没有这套表（缺表 / 只建了子集）。\n2. 字段名是否与标准一致（改名、缩写不同、多字少字）。\n3. 字段类型与长度（C(8) 还是 C(10)、时间字段是 DATETIME 还是字符串）。\n4. 编码位数（STCD 是 8 位还是更长、行政区划码位数）。\n5. 有没有省份自己加的表和字段（自选动作，标准里没有）。\n6. 数据粒度（5 分钟 / 1 小时 / 日）与时间字段含义（时段末还是时段初）。\n\n差异结论写进该项目的领域知识（L4），后续所有取数逻辑按实际库写，并在代码里注明与标准的偏差。\n\n来源：负责人确认的口径（2026-12-24）+ SL323-2011 标准本身	team	雨水情库	rule	proposed	\N	\N	[]	["material:实时雨水情数据库 SL323-2011 总索引与命名规范"]	2026-12-24T03:08:26.290Z	rainwater-db-import	\N	\N	\N	\N
item_cb631950a9b0401a9ff626b810ad20b4	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TABLE_D 表属性信息表（字典信息类 (Dictionary Information)）	表：ST_TABLE_D（表属性信息表）\n类别：字典信息类 (Dictionary Information)（表编号 ST_006_0001）\n主键：TABID(1)\n关键字段：TABID\n字段（6）：\n- TABID（表标识）：C(20) · 主键1 · 关键 —— 数据库中各数据表的表标识。\n- TABNO（表编号）：C(11) · 辅助 —— 本标准中各数据表的表编号。\n- TABCN（表中文名）：VC(30) · 辅助 —— 表的中文名称。按本标准附录A中的附表1规定填入。\n- TABEN（表英文名）：VC(200) · 辅助 —— 表的英文名。按本标准附录A中的附表1规定填入。\n- EXCHFL（交换标示）：C(1) · 辅助 —— 用于标示本表是否需要进行信息交换。0：不是，1：是。默认值为0\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_006_0001"]	2026-12-24T03:26:24.408Z	rainwater-db-import	\N	\N	\N	\N
item_0120b69251ca49939b7af3b6ad175247	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_FIELD_D 字段属性信息表（字典信息类 (Dictionary Information)）	表：ST_FIELD_D（字段属性信息表）\n类别：字典信息类 (Dictionary Information)（表编号 ST_006_0002）\n主键：TABID(1)，FLID(2)\n关键字段：TABID、FLID\n字段（12）：\n- TABID（表标识）：C(20) · 主键1 · 关键 —— 同10.1节中“表标识“字段。\n- FLID（字段标识）：C(20) · 主键2 · 关键 —— 各表的字段标识，按本标准附录B中的附表2规定填列。\n- FLSID（字段序号）：N(2) · 辅助 —— 用于标识字段在表中的顺序。\n- FLCN（字段中文名）：VC(40) · 辅助 —— 字段的中文名。按本标准附录B中的附表2规定填入。\n- FLEN（字段英文名）：VC(200) · 辅助 —— 字段的英文名。按本标准附录B中的附表2规定填入。\n- FLTL（字段类型及长度）：VC(20) · 辅助 —— 字段的类型及长度。按本标准相关规定填入。\n- NLAT（空值属性）：C(1) · 辅助 —— 字段可否取空值的标记。不允许空值填“N”，否则填空字符串。\n- UNNM（计量单位名称）：VC(30) · 辅助 —— 字段取值的计量单位名称。按附录B中的附表2规定的单位名称填入。无计量单位的字段取空字符串。\n- FCHSC（取值范围）：C(20) · 辅助 —— 字段的取值范围标记。\n- EUFL（枚举标示）：C(1) · 辅助 —— 用枚举的方法描述字段取值范围的取值为“1”，默认为空；表示需从枚举代码与描述语言对照表中解析具体含义。\n- PKAT（主键属性）：C(1) · 辅助 —— 字段是否为主键的标记。为主键的填入相应主键序号，否则填空字符串。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_006_0002"]	2026-12-24T03:26:24.417Z	rainwater-db-import	\N	\N	\N	\N
item_178b7f42942846f297a589656d487546	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_EUNTLANG_D 枚举代码与自然语言对照表（字典信息类 (Dictionary Information)）	表：ST_EUNTLANG_D（枚举代码与自然语言对照表）\n类别：字典信息类 (Dictionary Information)（表编号 ST_006_0003）\n主键：FLID(1)，EUCD(2)\n关键字段：FLID\n字段（4）：\n- FLID（字段标识）：VC(20) · 主键1 · 关键 —— 同10.2节中“字段标识”字段。\n- EUCD（枚举代码）：VC(10) · 主键2 · 辅助 —— 采用枚举法描述字段值的代码。\n- NTLANG（自然语言）：VC(200) · 辅助 —— 枚举代码的具体含义。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_006_0003"]	2026-12-24T03:26:24.425Z	rainwater-db-import	\N	\N	\N	\N
item_7026a2843a9648f790a2ebadcf7bcb55	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_ADDVCD_D 行政区域代码表（字典信息类 (Dictionary Information)）	表：ST_ADDVCD_D（行政区域代码表）\n类别：字典信息类 (Dictionary Information)（表编号 ST_006_0004）\n主键：ADDVCD(1)\n关键字段：ADDVCD\n字段（4）：\n- ADDVCD（行政区划码）：C(6) · 主键1 · 关键 —— 同5.1节中“行政区划码”字段。\n- ADDVNM（行政区划名）：VC(50) · 辅助 —— 行政区划的中文名称，按全称填入。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_006_0004"]	2026-12-24T03:26:24.434Z	rainwater-db-import	\N	\N	\N	\N
item_7b405e8d568a45b4afff6f5fb7f0c091	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_ENNMCD_D 中国河流名称代码表（字典信息类 (Dictionary Information)）	表：ST_ENNMCD_D（中国河流名称代码表）\n类别：字典信息类 (Dictionary Information)（表编号 ST_006_0005）\n主键：ENNMCD(1)\n关键字段：ENNMCD\n字段（4）：\n- ENNMCD（河流名称代码）：C(12) · 主键1 · 关键 —— 标识我国河流水系的编码，执行SL249。\n- BSNM（水系名称）：VC(30) · 辅助 —— 河流的中文名称，按全称填入。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_006_0005"]	2026-12-24T03:26:24.441Z	rainwater-db-import	\N	\N	\N	\N
item_6d06e5151a954abb8b78d3c96d19c0e3	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_ZQRL_B 水位流量关系曲线表（基本信息类 (Basic Information)）	表：ST_ZQRL_B（水位流量关系曲线表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0010）\n主键：STCD(1)，LNNM(2)，BGTM(3)，PTNO(4)\n关键字段：STCD\n字段（8）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段，本表指河道水文站测站编码。\n- LNNM（曲线名称）：C(30) · 主键2 · 辅助 —— 水位流量关系曲线的名称，用于标示曲线是某年启用的综合曲线还是采用某年典型洪水生成的曲线。\n- BGTM（启用时间）：DATETIME · 主键3 · 辅助 —— 该水位流量关系启用时间。\n- PTNO（点序号）：N(4) · 主键4 · 辅助 —— 水位和流量对应点在该条水位流量关系曲线中的顺序号，曲线序号从1开始，按发生的时间顺序依次递增。\n- Z（水位）：N(7,3) · 单位 m · 重要 —— 水位流量关系曲线上指定点的水位，计量单位为m。\n- Q（流量）：N(9,3) · 单位 m3/s · 重要 —— 水位流量关系曲线上指定点的流量，计量单位为m3/s。\n- COMMENTS（备注）：C(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0010"]	2026-12-24T03:26:24.449Z	rainwater-db-import	\N	\N	\N	\N
item_8410f3e3f6db49e0a9821ca2ccbbc835	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_ZVARL_B 库（湖）容曲线表（基本信息类 (Basic Information)）	表：ST_ZVARL_B（库（湖）容曲线表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0011）\n主键：STCD(1)，MSTM(2)，PTNO(3)\n关键字段：STCD\n字段（7）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段，本表指水库（湖泊）的代表水文站测站编码。\n- MSTM（施测时间）：DATETIME · 主键2 · 辅助 —— 该库（湖）曲线资料施测的代表日期。施测时间可只准确到日期，但小时数如果有记录的，宜按记录填写，否则填写当日8时0分。\n- PTNO（点序号）：N(4) · 主键3 · 辅助 —— 库水位和蓄水量对应点在该条库容曲线中的顺序号，点序号从1开始，按顺序依次递增。\n- RZ（库水位）：N(7,3) · 单位 m · 重要 —— 库（湖）内水位，计量单位为m。\n- W（蓄水量）：N(9,3) · 单位 106m3 · 重要 —— 与库（湖）水位相应的蓄水量，计量单位为106m3。\n- WSFA（水面面积）：N(7) · 单位 km2 · 辅助 —— 与库（湖）水位相应的水面面积，计量单位为km2，计至整数位。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0011"]	2026-12-24T03:26:24.457Z	rainwater-db-import	\N	\N	\N	\N
item_c346515246584feb9bf487845779047b	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_STORM_R 暴雨加报表（实时信息类 (Real-time Information)）	表：ST_STORM_R（暴雨加报表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0019）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（5）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 加报的暴雨量截止时间。\n- STRMDR（暴雨历时）：N(5,2) · 辅助 —— 同6.1节中“降水历时”字段。\n- STRMP（暴雨量）：N(4,1) · 单位 mm · 辅助 —— 暴雨加报的降水量，计量单位为mm。\n- WTH（天气状况）：C(1) · 辅助 —— 加报的暴雨量截止时间的天气情况，应按表31确定。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0019"]	2026-12-24T03:26:24.646Z	rainwater-db-import	\N	\N	\N	\N
item_61ca78cee0414d4580457ff3c1222eb4	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_FRAPAR_B 洪水频率分析参数表（基本信息类 (Basic Information)）	表：ST_FRAPAR_B（洪水频率分析参数表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0012）\n主键：STCD(1)，TPCYR(2)，VARTP(3)\n关键字段：STCD\n字段（11）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- TPCYR（典型年）：N(4) · 主键2 · 辅助 —— 测站频率分析成果的典型（代表）年份，采用公元纪年，用于区别不同类型、不同组成的洪水频率分析成果。\n- VARTP（统计变量类别）：C(3) · 主键3 · 辅助 —— 标识进行频率计算的统计量是何种水文要素，统计变量类别应按表25中确定。\n- AVRG（平均值）：N(11,4) · 辅助 —— 进行频率计算时所有参加统计分析的统计量样本的算术平均值，其数量单位根据统计变量类别字段的取值而定。\n- CV（离差系数）：N(5,3) · 辅助 —— 表示系列中各项数值对其均值的相对离散程度，它是系列均方差与均值之比。\n- CS（偏差系数）：N(5,3) · 辅助 —— 频率计算系列的偏差系数。\n- BGYR（开始年份）：N(4) · 辅助 —— 频率分析统计系列的开始年份，采用公元纪年。\n- EDYR（结束年份）：N(4) · 辅助 —— 频率分析统计系列的结束年份，采用公元纪年。\n- SPNUM（样本数量）：N(4) · 辅助 —— 频率统计系列的水文要素样本数量。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0012"]	2026-12-24T03:26:24.465Z	rainwater-db-import	\N	\N	\N	\N
item_0e4904689da54caf8f64f86955b6517f	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_FFRAR_B 洪水频率分析成果表（基本信息类 (Basic Information)）	表：ST_FFRAR_B（洪水频率分析成果表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0013）\n主键：STCD(1)，TPCYR(2)，RCINT(3)\n关键字段：STCD\n字段（15）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- TPCYR（典型年）：N(4) · 主键2 · 辅助 —— 同5.12节中“典型年”字段。\n- RCINT（重现期）：N(5) · 单位 a · 主键3 · 辅助 —— 测站指定典型年的相应水文要素的重现期，计量单位为a，计至整数。\n- Q（流量）：N(9,3) · 单位 m3/s · 重要 —— 对流量系列指测站重现期对应的洪峰流量，对水位系列，指相应重现期峰值水位的对应流量，计量单位为m。\n- Z（水位）：N(7,3) · 单位 m · 重要 —— 对水位系列指测站重现期对应的峰值水位，对流量系列，指相应重现期洪峰流量的对应水位，计量单位为m3/s。\n- W1（一日洪量）：N(11,4) · 单位 106m3 · 辅助 —— 相应重现期对应的最大1d洪量，计量单位为106m3。\n- W3（三日洪量）：N(11,4) · 单位 106m3 · 辅助 —— 相应重现期对应的最大3d洪量，计量单位为106m3。\n- W5（五日洪量）：N(11,4) · 单位 106m3 · 辅助 —— 相应重现期对应的最大5d洪量，计量单位为106m3。\n- W7（七日洪量）：N(11,4) · 单位 106m3 · 辅助 —— 相应重现期对应的最大7d洪量，计量单位为106m3。\n- W10（十日洪量）：N(11,4) · 单位 106m3 · 辅助 —— 相应重现期对应的最大10d洪量，计量单位为106m3。\n- W15（十五日洪量）：N(11,4) · 单位 106m3 · 辅助 —— 相应重现期对应的最大15d洪量，计量单位为106m3。\n- W30（三十日洪量）：N(11,4) · 单位 106m3 · 辅助 —— 相应重现期对应的最大30d洪量，计量单位为106m3。\n- W60（六十日洪量）：N(11,4) · 单位 106m3 · 辅助 —— 相应重现期对应的最大60d洪量，计量单位为106m3。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0013"]	2026-12-24T03:26:24.473Z	rainwater-db-import	\N	\N	\N	\N
item_3ac595c57588465bacd8602d800c0102	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVSECT_B 大断面测验成果表（基本信息类 (Basic Information)）	表：ST_RVSECT_B（大断面测验成果表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0014）\n主键：STCD(1)，MSTM(2)，VTNO(3)\n关键字段：STCD\n字段（8）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段，本表指进行断面测验的测站测站编码。\n- MSTM（施测时间）：DATETIME · 主键2 · 辅助 —— 测站大断面测量的时间，此字段是同一站点不同时期大断面测验成果的标识数据。同5.11节中“施测时间”字段。\n- BGBK（起测岸别）：C(1) · 辅助 —— 施测大断面时的起始岸别，当位于左岸时，填“L”，当位于右岸时，填“R”。\n- VTNO（垂线号）：N(4) · 主键3 · 辅助 —— 施测大断面的垂线序号，起测点为1，其它测点按相对于起测点的距离递增顺序依次递增。\n- DI（起点距）：N(8,3) · 单位 m · 辅助 —— 指定垂线与起测点垂线的距离，计量单位为m。\n- ZB（河底高程）：N(8,3) · 单位 m · 辅助 —— 指定垂线处的河底高程，计量单位为m。\n- COMMENTS（备注）：C(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0014"]	2026-12-24T03:26:24.482Z	rainwater-db-import	\N	\N	\N	\N
item_f1931296f13042a8a42dc3a8ab1ec46f	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_INSTCD_B 单位名称编码表（基本信息类 (Basic Information)）	表：ST_INSTCD_B（单位名称编码表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0015）\n主键：INSTCD(1)\n关键字段：INSTCD\n字段（4）：\n- INSTCD（单位代码）：C(10) · 主键1 · 关键 —— 水文系统的单位编码，其编码按以下规定执行：\n- INSTNM（单位名称）：C(60) · 辅助 —— 单位的中文名称，按以下规定取值：\n- LOCALITY（交换管理单位）：C(10) · 辅助 —— 同5.1节中”交换管理单位”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0015"]	2026-12-24T03:26:24.491Z	rainwater-db-import	\N	\N	\N	\N
item_670eb81a48d343319537d03cc9d33aa7	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_STBPRP_B 测站基本属性表（基本信息类 (Basic Information)）	表：ST_STBPRP_B（测站基本属性表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0001）\n主键：STCD(1)，LOCALITY(2)\n关键字段：STCD、STNM、ADDVCD\n字段（27）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 是由全国统一编制的，用于标识涉及报送降水、蒸发、河道、水库、闸坝、泵站、潮汐、沙情、冰情、墒情、地下水、水文预报等信息的各类测站的站码。测站编码具有唯一性，由数字和大写字母组成的8位字符串，按《全国水文测站编码》执行。\n- STNM（测站名称）：C(30) · 关键 —— 测站编码所代表测站的中文名称。\n- RVNM（河流名称）：C(30) · 辅助 —— 测站所属河流的中文名称。\n- HNNM（水系名称）：C(30) · 辅助 —— 测站所属水系的中文名称。\n- BSNM（流域名称）：C(30) · 辅助 —— 测站所属流域的中文名称。\n- LGTD（经度）：N(10,6) · 单位 (°) · 辅助 —— 测站代表点所在地理位置的东经度，单位为度，保留6位小数。\n- LTTD（纬度）：N(10,6) · 单位 (°) · 辅助 —— 测站代表点所在地理位置的北纬度，单位为度，保留6位小数。\n- STLC（站址）：C(50) · 辅助 —— 测站代表点所在地县级以下详细地址。\n- ADDVCD（行政区划码）：C(6) · 关键 —— 测站代表点所在地的行政区划代码。行政区划代码编码按GB /T 2260执行。\n- DTMNM（基面名称）：C(16) · 辅助 —— 测站观测水位时所采用的基面高程系的名称。除特别注明以外，本数据表中存储的关于某一测站的所有高程、水位数值均是相对于该测站基面的。\n- DTMEL（基面高程）：N(7,3) · 单位 m · 重要 —— 测站观测水位时所采用基面高程系的基准面与该水文站所在流域的基准高程系基准面的高差，计量单位为m。\n- DTPR（基面修正值）：N(7,3) · 单位 m · 重要 —— 测站基于基面高程的水位值，遇水位断面沉降等因素影响需要设置基面修正值来修正水位为基面高程，计量单位为m。\n- STTP（站类）：C(2) · 辅助 —— 标识测站类型的两位字母代码。测站类型代码由两位大写英文字母组成，第一位固定不变，表示大的测站类型，第二位根据情况可以扩展，表示大的测站类型的细分，如果没有细分的情况下，重复第一位。大的测站类型目前分为8种。测站类型及其代码应按表5确定。\n- FRGRD（报汛等级）：C(1) · 辅助 —— 描述测站报汛的级别，取值及其含义见表6。\n- ESSTYM（建站年月）：C(6) · 辅助 —— 测站完成建站的时间。编码格式为： YYYYMM。\n- BGFRYM（始报年月）：C(6) · 辅助 —— 测站建站后开始报汛的时间。编码格式同建站年月。\n- ATCUNIT（隶属行业单位）：C(20) · 辅助 —— 测站所隶属的行业管理单位。\n- ADMAUTH（信息管理单位）：C(20) · 辅助 —— 测站信息报送质量责任单位，依据水利部水文局下发的文件《全国水情信息报送质量管理规定》（水文情〔2008〕5号），承担信息报送管理责任。\n- LOCALITY（交换管理单位）：C(10) · 主键2 · 辅助 —— 测站信息交换管理单位。其取值见表7。\n- STBK（测站岸别）：C(1) · 辅助 —— 描述测站站房位于河流的左岸或右岸的代码，取“0”表示观测站房位于河流的左岸，取“1”表示测站站房位于河流的右岸，若测站并不在河流上，则置为空值。\n- STAZT（测站方位）：N(3) · 单位 (°) · 辅助 —— 测站岸边面向测验断面所处的方位，单位为(°)。取值范围为指向正北定为0°，逆时针按照45°步长取值。\n- DSTRVM（至河口距离）：N(6,1) · 单位 km · 辅助 —— 自测站基本水尺断面至该河直接汇入的河、库、湖、海汇合口的河流长度，灌渠或无尾河取空值，单位为km，计至一位小数。\n- DRNA（集水面积）：N(7) · 单位 km2 · 辅助 —— 测站上游由该站控制的流域面积，单位为km2，计至整数位。\n- PHCD（拼音码）：C(6) · 系统 —— 用于快速输入测站名称的编码，采用测站名称的汉语拼音首字母构成，不区分大小写。\n- USFL（启用标志）：C(1) · 辅助 —— 启用标志取值“0”和“1”。当取值为“1”时，代表启用该站报汛；当测站报汛出现异常情况无法马上排除时，启用标识应设为“0”，停止该站报汛，默认值为“1”。\n- COMMENTS（备注）：VC(200) · 系统 —— 用于记载该条记录的一些描述性的文字，最长不超过100个汉字。\n- MODITIME（时间戳）：DATETIME · 系统 —— 用于保存该条记录的最新插入或者修改时间，取系统日期时间，精确到秒。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0001"]	2026-12-24T03:26:24.500Z	rainwater-db-import	\N	\N	\N	\N
item_f07b70281d844f5f903909459264a395	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_STSMTASK_B 测站报送任务表（基本信息类 (Basic Information)）	表：ST_STSMTASK_B（测站报送任务表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0002）\n主键：STCD(1)\n关键字段：STCD\n字段（22）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— *(详见文档原文)*\n- DFRTMS（报汛段次）：N(2) · 辅助 —— *(详见文档原文)*\n- PFL（降水量标志）：C(1) · 辅助 —— *(详见文档原文)*\n- EFL（蒸发量标志）：C(1) · 辅助 —— *(详见文档原文)*\n- ZFL（水位标志）：C(1) · 辅助 —— *(详见文档原文)*\n- QFL（流量标志）：C(1) · 辅助 —— *(详见文档原文)*\n- WFL（蓄水量标志）：C(1) · 辅助 —— *(详见文档原文)*\n- INQFL（入库流量标志）：C(1) · 辅助 —— *(详见文档原文)*\n- DAMFL（闸门启闭标志）：C(1) · 辅助 —— *(详见文档原文)*\n- OTQFL（出库流量标志）：C(1) · 辅助 —— *(详见文档原文)*\n- WDWVFL（风浪标志）：C(1) · 辅助 —— *(详见文档原文)*\n- SEDFL（泥沙标志）：C(1) · 辅助 —— *(详见文档原文)*\n- ICEFL（冰情标志）：C(1) · 辅助 —— *(详见文档原文)*\n- PPFL（引水量标志）：C(1) · 辅助 —— *(详见文档原文)*\n- DRNFL（排水量标志）：C(1) · 辅助 —— *(详见文档原文)*\n- SOILFL（墒情标志）：C(1) · 辅助 —— *(详见文档原文)*\n- GRWFL（地下水标志）：C(1) · 辅助 —— *(详见文档原文)*\n- STATFL（旬月统计标志）：C(1) · 辅助 —— *(详见文档原文)*\n- OFFICER（测站联系人）：C(12) · 辅助 —— *(详见文档原文)*\n- MPHONE（移动电话号码）：C(11) · 辅助 —— *(详见文档原文)*\n- SPHONE（固定电话号码）：C(12) · 辅助 —— *(详见文档原文)*\n- MODITIME（时间戳）：DATETIME · 系统 —— *(详见文档原文)*	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0002"]	2026-12-24T03:26:24.509Z	rainwater-db-import	\N	\N	\N	\N
item_56a760554a6448d68360ca917536b5dd	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RSVRSTRL_B 库（湖）站关系表（基本信息类 (Basic Information)）	表：ST_RSVRSTRL_B（库（湖）站关系表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0003）\n主键：STCD(1)，RLSTCD(2)，IOMRK(3)\n关键字段：STCD、RLSTCD\n字段（4）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。一般情况下，对于水库的测站编码，采用编报该水库主要水情的测站编码；对于湖泊的测站编码，采用具有代表性的水位站测站编码。\n- RLSTCD（关联站码）：C(8) · 主键2 · 关键 —— 与测站编码所代表的水库（湖）相关联的测站编码。\n- IOMRK（入出库标志）：C(1) · 主键3 · 辅助 —— 描述关联测站在水库（湖）中的地位和资料的性质，入出库标志及意义应按表10确定。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0003"]	2026-12-24T03:26:24.517Z	rainwater-db-import	\N	\N	\N	\N
item_77db0adca9054751bbfa076285aaf923	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVFCCH_B 河道站防洪指标表（基本信息类 (Basic Information)）	表：ST_RVFCCH_B（河道站防洪指标表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0005）\n主键：STCD(1)\n关键字段：STCD\n字段（31）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。包括河道水文（水位）站、堰闸水文站和潮汐水文站的测站编码。\n- LDKEL（左堤高程）：N(7,3) · 单位 m · 辅助 —— 测站测验断面左岸防洪大堤与水位同基面的堤顶高程，计量单位为m。\n- RDKEL（右堤高程）：N(7,3) · 单位 m · 辅助 —— 测站测验断面右岸防洪大堤与水位同基面的堤顶高程，计量单位为m。\n- WRZ（警戒水位）：N(7,3) · 单位 m · 辅助 —— 测站测验断面临河防洪大堤，根据堤防质量、渗流现象以及历年防汛情况，有可能出险的洪水水位，计量单位为m。\n- WRQ（警戒流量）：N(9,3) · 单位 m3/s · 辅助 —— 测站测验断面，根据堤防质量、渗流现象以及历年防汛情况，有可能出险的通过流量，计量单位为m3/s。\n- GRZ（保证水位）：N(7,3) · 单位 m · 辅助 —— 测站测验断面的防洪设计水位或历史上防御过的最高洪水位，计量单位为m。\n- GRQ（保证流量）：N(9,3) · 单位 m3/s · 辅助 —— 测站测验断面的防洪设计通过流量或历史上防御过的最大通过流量，计量单位为m3/s。\n- FLPQ（平滩流量）：N(9,3) · 单位 m3/s · 辅助 —— 在有河槽和滩地分布的河段，河水上涨出槽开始漫滩的临界流量，计量单位为m3/s。\n- OBHTZ（实测最高水位）：N(7,3) · 单位 m · 辅助 —— 测站测验断面历史上实测到的最高洪水位，计量单位为m。\n- OBHTZTM（实测最高水位出现时间）：DATETIME · 重要 —— 实测最高洪水位的发生时间。\n- IVHZ（调查最高水位）：N(7,3) · 单位 m · 辅助 —— 调查到的测站测验断面历史上曾经发生洪水的最高水位，计量单位为m。\n- IVHZTM（调查最高水位出现时间）：DATETIME · 重要 —— 调查最高水位的发生时间。\n- OBMXQ（实测最大流量）：N(9,3) · 单位 m3/s · 辅助 —— 测站测验断面历史上实测到的最大流量，计量单位为m3/s。\n- OBMXQTM（实测最大流量出现时间）：DATETIME · 重要 —— 实测最大流量的发生时间。\n- IVMXQ（调查最大流量）：N(9,3) · 单位 m3/s · 辅助 —— 调查到的测站测验断面历史上曾经发生洪水的最大流量，计量单位为m3/s。\n- IVMXQTM（调查最大流量出现时间）：DATETIME · 重要 —— 调查最大流量的发生时间。\n- HMXS（历史最大含沙量）：N(9,3) · 单位 kg/m3 · 辅助 —— 测站测验断面历史上实测到的最大含沙量，计量单位为kg/m3。\n- HMXSTM（历史最大含沙量出现时间）：DATETIME · 重要 —— 历史最大含沙量的发生时间。\n- HMXAVV（历史最大断面平均流速）：N(9,3) · 单位 m/s · 辅助 —— 测站测验断面历史上实测到的最大断面平均流速，计量单位为m/s。\n- HMXAVVTM（历史最大断面平均流速出现时间）：DATETIME · 重要 —— 发生历史最大断面平均流速的时间。\n- HLZ（历史最低水位）：N(7,3) · 单位 m · 辅助 —— 测站测验断面历史上曾经发生的最低水位，计量单位为m。\n- HLZTM（历史最低水位出现时间）：DATETIME · 重要 —— 历史最低水位的发生时间。\n- HMNQ（历史最小流量）：N(9,3) · 单位 m3/s · 辅助 —— 测站测验断面历史上实测到的最小流量，计量单位为m3/s。\n- HMNQTM（历史最小流量出现时间）：DATETIME · 重要 —— 历史最小流量的发生时间。\n- TAZ（高水位告警值）：N(7,3) · 单位 m · 辅助 —— 为汛情监视应用设定的测站高水位值，一般取高于该测站警戒水位，低于保证水位，计量单位为m。\n- TAQ（大流量告警值）：N(9,3) · 单位 m3/s · 辅助 —— 为汛情监视应用设定的测站大流量值，一般取大于该测站警戒流量，小于该测站保证流量，计量单位为m3/s。\n- LAZ（低水位告警值）：N(7,3) · 单位 m · 辅助 —— 为旱情监视应用设定的测站低水位值，计量单位为m。\n- LAQ（小流量告警值）：N(9,3) · 单位 m3/s · 辅助 —— 为旱情监视应用设定的测站小流量值，计量单位为m3/s。\n- SFZ（启动预报水位标准）：N(7,3) · 单位 m · 辅助 —— 为开展洪水作业预报设定的测站水位标准值。当测站水位超过该水位标准值时，应开展洪水作业预报。该水位标准值一般取低于测站警戒水位，计量单位为m。\n- SFQ（启动预报流量标准）：N(9,3) · 单位 m3/s · 辅助 —— 为开展洪水作业预报设定的测站流量标准值。当测站流量超过该流量标准值时，应开展洪水作业预报。该流量标准值一般取小于测站警戒流量，计量单位为m3/s。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0005"]	2026-12-24T03:26:24.533Z	rainwater-db-import	\N	\N	\N	\N
item_42b23449279a4d9dac562cf3497a275b	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RSVRFCCH_B 库（湖）站防洪指标表（基本信息类 (Basic Information)）	表：ST_RSVRFCCH_B（库（湖）站防洪指标表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0006）\n主键：STCD(1)\n关键字段：STCD\n字段（27）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段，本表指库（湖）水文站测站编码。\n- RSVRTP（水库类型）：C(1) · 辅助 —— 根据水库蓄水量而对水库划分的级别，水库类型及其代码应按表15确定。\n- DAMEL（坝顶高程）：N(7,3) · 单位 m · 辅助 —— 库（湖）水文站所代表水库（湖）的大坝顶的高程，计量单位为m。\n- CKFLZ（校核洪水位）：N(7,3) · 单位 m · 重要 —— 水库遇到校核标准洪水时，水库坝前达到的最高洪水位，计量单位为m。\n- DSFLZ（设计洪水位）：N(7,3) · 单位 m · 重要 —— 水库遇到设计标准洪水时，水库坝前达到的最高洪水位，计量单位为m。\n- NORMZ（正常高水位）：N(7,3) · 单位 m · 辅助 —— 水库在正常运行（包括防洪和兴利），水库坝前允许达到的最高水位，计量单位为m。\n- DDZ（死水位）：N(7,3) · 单位 m · 辅助 —— 水库在正常运用情况下，允许消落到的最低水位，计量单位为m。\n- ACTZ（兴利水位）：N(7,3) · 单位 m · 辅助 —— 水库正常运用情况下，为满足设计的兴利要求，在设计枯水年（或枯水段）开始供水时应蓄到的水位，计量单位为m。\n- TTCP（总库容）：N(9,3) · 单位 106m3 · 辅助 —— 水库的最大蓄水库容，计量单位为106m3。\n- FLDCP（防洪库容）：N(9,3) · 单位 106m3 · 辅助 —— 一般为汛限水位与设计洪水位间的库容，计量单位为106m3。\n- ACTCP（兴利库容）：N(9,3) · 单位 106m3 · 辅助 —— 兴利水位与死水位间的库容，计量单位为106m3。\n- DDCP（死库容）：N(9,3) · 单位 106m3 · 辅助 —— 死水位以下的库容，计量单位为106m3。\n- HHRZ（历史最高库水位）：N(7,3) · 单位 m · 辅助 —— 建库以来出现的最高库水位，计量单位为m。\n- HMXW（历史最大蓄水量）：N(9,3) · 单位 106m3 · 辅助 —— 建库以来达到过的最大蓄水量，计量单位为106m3。\n- HHRZTM（历史最高库水位（蓄水量）出现时间）：DATETIME · 重要 —— *(详见文档原文)*\n- HMXINQ（历史最大入流）：N(9,3) · 单位 m3/s · 辅助 —— 建库以来发生的最大入库流量，计量单位为m3/s。\n- RSTDR（历史最大入流时段长）：N(5,2) · 辅助 —— 推求历史最大入流的时段长。\n- HMXINQTM（历史最大入流出现时间）：DATETIME · 重要 —— 出现历史最大入流的时间。\n- HMXOTQ（历史最大出流）：N(9,3) · 单位 m3/s · 辅助 —— 建库以来发生的最大出库流量，计量单位为m3/s。\n- HMXOTQTM（历史最大出流出现时间）：DATETIME · 重要 —— 水库出现历史最大出流的时间。\n- HLRZ（历史最低库水位）：N(7,3) · 单位 m · 辅助 —— 建库以来出现的最低的库水位，计量单位为m。\n- HLRZTM（历史最低库水位出现时间）：DATETIME · 重要 —— 出现水库历史最低水位的时间。\n- HMNINQ（历史最小日均入流）：N(9,3) · 单位 m3/s · 辅助 —— 建库以来发生的最小日均入库流量，计量单位为m3/s。\n- HMNINQTM（历史最小日均入流出现时间）：DATETIME · 重要 —— 出现水库历史最小日均入库流量的时间。\n- LAZ（低水位告警值）：N(7,3) · 单位 m · 辅助 —— 为旱情监视应用设定的库（湖）站低水位值，取值一般介于死水位和汛限水位之间，计量单位为m。\n- SFQ（启动预报流量标准）：N(9,3) · 单位 m3/s · 辅助 —— 为开展洪水作业预报设定的入库流量标准值。当入库流量超过该流量标准值时，应开展洪水作业预报。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0006"]	2026-12-24T03:26:24.542Z	rainwater-db-import	\N	\N	\N	\N
item_54a9664e023b41a88cb98b7c759e050e	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RSVRFSR_B 库（湖）站汛限水位表（基本信息类 (Basic Information)）	表：ST_RSVRFSR_B（库（湖）站汛限水位表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0007）\n主键：STCD(1)，BGMD(2)\n关键字段：STCD\n字段（7）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段，本表指水库（湖泊）水文站测站编码。\n- BGMD（开始月日）：C(4) · 主键2 · 辅助 —— 对应汛限水位开始启用的日期，编码格式为：MMDD。\n- EDMD（结束月日）：C(4) · 辅助 —— 对应汛限水位使用的结束日期，编码格式同开始月日。\n- FSLTDZ（汛限水位）：N(7,3) · 单位 m · 辅助 —— 水库（湖）在指定时期的限制水位，计量单位为m。\n- FSLTDW（汛限库容）：N(9,3) · 单位 106m3 · 辅助 —— 汛限水位对应的库容，计量单位为m3/s。\n- FSTP（汛期类别）：C(1) · 辅助 —— 开始月日至结束月日时段限定的类型，汛期类别及其代码应按表17中确定。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0007"]	2026-12-24T03:26:24.550Z	rainwater-db-import	\N	\N	\N	\N
item_cf2cb2621f14403186147055b05ca340	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_SOILCH_B 土壤墒情特征值表（基本信息类 (Basic Information)）	表：ST_SOILCH_B（土壤墒情特征值表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0008）\n主键：STCD(1)\n关键字段：STCD\n字段（12）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段，本表指拍报墒情信息的测站编码。\n- SLTP（土壤类别）：C(1) · 辅助 —— 描述观测地的土壤类别，土壤类别及其代码应按表19中确定。\n- SLTX（土壤质地）：C(2) · 辅助 —— 描述观测地不同土壤类别的土壤质地，土壤质地及其代码应按表20中确定。\n- SFBR（土壤结构）：C(20) · 辅助 —— 描述土壤为何种结构层次等。\n- SSPG（土壤比重）：N(4,2) · 辅助 —— 描述土壤比重。\n- DSD（土壤干容重）：N(4,2) · 辅助 —— 描述土壤的干容重。\n- SPOR（土壤孔隙度）：N(4,2) · 辅助 —— 描述土壤孔隙度。\n- SHWC（饱和含水量）：N(4,2) · 单位 % · 辅助 —— 描述土壤处于水分饱和状态的含水量，计量单位为%。\n- FDCP（田间持水量）：N(4,2) · 单位 % · 辅助 —— 描述土壤样品毛管悬着水的最大含量，计量单位为%。\n- WLCP（凋萎含水量）：N(4,2) · 单位 % · 辅助 —— 描述植物因缺水发生凋萎时的土壤含水量，计量单位为%。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0008"]	2026-12-24T03:26:24.558Z	rainwater-db-import	\N	\N	\N	\N
item_9972d9605ed8409e9ae751f719a0191f	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TIDEAV_R 潮汐水情多日均值表（实时信息类 (Real-time Information)）	表：ST_TIDEAV_R（潮汐水情多日均值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0024）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（5）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指潮位站的测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- AVHTDZ（平均高潮位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站高潮位的平均值，计量单位为m。\n- AVLTDZ（平均低潮位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站低潮位的平均值，计量单位为m。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0024"]	2026-12-24T03:26:24.695Z	rainwater-db-import	\N	\N	\N	\N
item_151a98f90c7b44908891deb90ff66430	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_FSDR_B 洪水传播时间表（基本信息类 (Basic Information)）	表：ST_FSDR_B（洪水传播时间表）\n类别：基本信息类 (Basic Information)（表编号 ST_001_0009）\n主键：UPSTCD(1)，DWSTCD(2)，QMGN(3)\n关键字段：UPSTCD\n字段（9）：\n- UPSTCD（上游站码）：C(8) · 主键1 · 关键 —— 河段上游端测站的测站编码，编码格式见4.1节中“测站编码”字段。\n- DWSTCD（下游站码）：C(8) · 主键2 · 辅助 —— 河段下游端测站的测站编码，编码格式见4.1节中“测站编码”字段。\n- RCHLEN（河段长）：N(3) · 单位 km · 辅助 —— 从上游测站到下游测站的河道长度，计量单位为km，计至整数位。\n- SFTQ（安全泄量）：N(9,3) · 单位 m3/s · 辅助 —— 上游测站和下游测站之间河道确保安全允许通过的最大流量，计量单位为m3/s。\n- QMGN（流量量级）：N(5) · 单位 m3/s · 主键3 · 辅助 —— 传播时间对应的洪水流量量级，计量单位为m3/s。\n- MNTRTM（最小传播时间）：N(5,2) · 单位 h · 辅助 —— 相应量级洪水从上游测站传播到下游测站的最小时间，计量单位为h。\n- MXTRTM（最大传播时间）：N(5,2) · 单位 h · 辅助 —— 相应量级洪水从上游测站传播到下游测站的最大时间，计量单位为h。\n- AVTRTM（平均传播时间）：N(5,2) · 单位 h · 辅助 —— 相应量级洪水从上游测站传播到下游测站耗用时间的平均值，计量单位为h。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_001_0009"]	2026-12-24T03:26:24.566Z	rainwater-db-import	\N	\N	\N	\N
item_6807915315494a55bf9b651fd092e52d	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TIDE_R 潮汐水情表（实时信息类 (Real-time Information)）	表：ST_TIDE_R（潮汐水情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0010）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（7）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码“字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 同6.5节中“时间“字段。\n- TDZ（潮位）：N(7,3) · 单位 m · 辅助 —— 潮位站的潮水位，计量单位为m。\n- AIRP（气压）：N(5) · 单位 102Pa · 辅助 —— 潮位站的大气压力，计量单位为102Pa。\n- TDCHRCD（潮水特征码）：C(1) · 辅助 —— 潮水的特征描述，同6.5节中“河水特征码”字段。\n- TDPTN（潮势）：C(1) · 辅助 —— 潮位变化的趋势，同6.5节中“水势”字段。\n- HLTDMK（高低潮标志）：C(1) · 辅助 —— 描述潮位在一日中高低潮的情况，高低潮标志及其代码应按表49确定。\n\n枚举/代码表：1 日高高潮；2 日低高潮；3 日高低潮；4 日低低潮	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0010"]	2026-12-24T03:26:24.574Z	rainwater-db-import	\N	\N	\N	\N
item_6b0605572e9c4ede98e8d9881d1351cd	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WDWV_R 风浪信息表（实时信息类 (Real-time Information)）	表：ST_WDWV_R（风浪信息表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0011）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（6）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 同6.5节中“时间”字段。\n- WNDV（风速）：N(4,1) · 单位 m/s · 辅助 —— 测站测验得到的风速，计量单位为m/s，记至1位小数。\n- WNDPWR（风力）：N(2) · 辅助 —— 测站测验得到的风力等级，风力等级的计量标准为蒲福氏等级, 取值为1～12。不同风速对应风力等级应按表51确定。\n- WNDDIR（风向）：C(2) · 辅助 —— 测站测验得到的风吹来的方向，风向用8个数字来分别代表8个不同的方向，应按表52确定。\n- WVHGT（浪高）：N(4) · 单位 cm · 辅助 —— 测站测验得到的风浪浪高，计量单位为cm，计至整数位。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0011"]	2026-12-24T03:26:24.582Z	rainwater-db-import	\N	\N	\N	\N
item_3cb03023faed4929a6de32d229458121	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_SED_R 含沙量表（实时信息类 (Real-time Information)）	表：ST_SED_R（含沙量表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0012）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（5）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 含沙量的取样时间。\n- S（含沙量）：N(9,3) · 单位 kg/m3 · 辅助 —— 断面平均含沙量，计量单位为kg/m3。\n- SCHRCD（含沙量特征码）：C(1) · 辅助 —— 描述含沙量的特征，含沙量特征及其代码应按表54确定。\n- SMT（含沙量测法）：C(1) · 辅助 —— 含沙量的测算方式，测算方式及其代码应按表55确定。\n\n枚举/代码表：1 日均含沙量；1 混合法；2 单沙法；3 单位水样推估法；4 实测断面平均含沙量；9 其它方法	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0012"]	2026-12-24T03:26:24.591Z	rainwater-db-import	\N	\N	\N	\N
item_efe1fec23d8e4df6b7270ccfee6e4a4a	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TMP_R 气温水温表（实时信息类 (Real-time Information)）	表：ST_TMP_R（气温水温表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0013）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（4）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 气温及水温的测验时间。\n- ATMP（气温）：N(3,1) · 单位 ℃ · 辅助 —— 相应时间测站的气温，计量单位为℃。\n- WTMP（水温）：N(3,1) · 单位 ℃ · 辅助 —— 相应时间测站测验河段的水温，计量单位为℃。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0013"]	2026-12-24T03:26:24.598Z	rainwater-db-import	\N	\N	\N	\N
item_f4ae1893903d4495bcb58acb00425f97	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TMPAV_R 气温水温多日均值表（实时信息类 (Real-time Information)）	表：ST_TMPAV_R（气温水温多日均值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0025）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（5）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- AVATMP（平均气温）：N(3,1) · 单位 ℃ · 辅助 —— 统计时段内气温的平均值，计量单位为℃。\n- AVWTMP（平均水温）：N(3,1) · 单位 ℃ · 辅助 —— 统计时段内水温的平均值，计量单位为℃。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0025"]	2026-12-24T03:26:24.703Z	rainwater-db-import	\N	\N	\N	\N
item_0bb000198d2042d1aaa2db3b5329dc47	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_QLICEINF_R 定性冰情表（实时信息类 (Real-time Information)）	表：ST_QLICEINF_R（定性冰情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0014）\n主键：TM(1)，STCD(2)，EXKEY(3)\n关键字段：STCD、TM\n字段（9）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 冰情发生的时间。\n- EXKEY（扩展关键字）：C(1) · 主键3 · 系统 —— 同6.8节中“扩展关键字”字段。\n- QLTICD（定性冰情号）：C(2) · 辅助 —— 定性冰情现象的编号，定性冰情现象及其代码应按表58确定。\n- RLPSTN（相对位置）：C(4) · 辅助 —— *(详见文档原文)*\n- RLDSTN（相对距离）：N(3,1) · 单位 km · 辅助 —— 冰情发生地距测站测验断面的距离，计量单位为km, 计至1位小数。\n- QLTITHK（定性冰厚）：N(4,1) · 单位 cm · 辅助 —— 定性冰情现象中冰的厚度，计量单位为cm，计至1位小数。\n- IOSNDP（冰上雪深）：N(2) · 单位 cm · 辅助 —— 定性冰情现象中冰面上的积雪深度，计量单位为cm，计至整数。\n- IUDFSTHK（冰下冰花厚）：N(2) · 辅助 —— 定性冰情现象中冰下冰花厚度与冰下水深的比例关系，冰下冰花厚的描述方法为冰花厚占冰下水深的十分之几，取值范围为0～10。\n\n枚举/代码表：0 测验河段；1 测验河段的上游；2 测验河段的下游	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0014"]	2026-12-24T03:26:24.605Z	rainwater-db-import	\N	\N	\N	\N
item_53915802bdf34028a306dd73b42885e0	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_QTICEINF_R 定量冰情表（实时信息类 (Real-time Information)）	表：ST_QTICEINF_R（定量冰情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0015）\n主键：TM(1)，STCD(2)，EXKEY(3)\n关键字段：STCD、TM\n字段（24）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 同 5.14节中“时间”字段。\n- EXKEY（扩展关键字）：C(1) · 主键3 · 系统 —— 同 5.8节中“扩展关键字”字段。\n- QNTICD（定量冰情号）：C(1) · 辅助 —— 测站列报的定量冰情现象编号，定量冰情及其代码应按表61确定。\n- RLPSTN（相对位置）：C(4) · 辅助 —— 同6.14节中“相对位置”字段。\n- RLDSTN（相对距离）：N(3,1) · 单位 km · 辅助 —— 同6.14节中“相对距离”字段。\n- LBDIWD（左岸冰宽）：N(1) · 辅助 —— 左岸边冰宽和水面宽度的比，用岸冰占水面宽的十分之几来描述, 小于0.5计为0。\n- RBDIWD（右岸冰宽）：N(1) · 辅助 —— 右岸边冰宽和水面宽度的比，用岸冰占水面宽的十分之几来描述, 小于0.5计为0。\n- BDITHK（岸冰厚度）：N(4,1) · 单位 cm · 辅助 —— 岸冰的平均厚度，岸冰厚度计量单位为cm，保留1位小数。\n- IRCON（流冰密度）：N(1) · 辅助 —— 流冰花或流冰占水面的宽度比，流冰密度用流冰花或流冰占水面宽的十分之几来描述, 小于0.5计为0。\n- DITHK（流冰厚度）：N(4,1) · 单位 cm · 辅助 —— 流冰的平均厚度，平均厚度的计量单位为cm, 计至1位小数。\n- MXIA（最大冰块面积）：N(4) · 单位 m2 · 辅助 —— 流冰中最大冰块的面积，最大冰块面积计量单位为m2, 计至整数位。\n- MXIV（最大冰块流速）：N(3,1) · 单位 m/s · 辅助 —— 最大冰块的流动速度，最大冰块流速计量单位为m/s米每秒, 计至1位小数。\n- IQ（冰流量）：N(9,3) · 单位 m3/s · 辅助 —— 单位时间流过测验断面的冰量，冰流量的计量单位为m3/s, 计至3位小数。\n- FRZPROP（封冻性质）：C(1) · 辅助 —— 河面封冻结冰的性质代码，封冻性质及其代码应按表62确定。\n- BRKPROP（解冻性质）：C(1) · 辅助 —— 河面封冰解冻的性质代码，解冻性质及其代码应按表63确定。\n- DIPCK（流冰堆积）：N(1) · 辅助 —— 流冰堆积的宽度占河面的宽度比，流冰堆积密度用流冰堆积的宽度占河宽的十分之几来描述, 小于0.5计为0。\n- IDAMGRW（冰坝发展）：C(1) · 辅助 —— 冰坝发展变化的趋势，冰坝发展趋势及其代码应按表64确定。\n- IDAMHGT（冰坝高度）：N(3,1) · 单位 m · 辅助 —— 冰坝高出上游水位的平均高度，计量单位为m，计至1位小数。\n- IDAMWD（冰坝宽度）：N(7,3) · 单位 m · 辅助 —— 冰坝顺河流方向的长度，计量单位为m, 计至2位小数。\n- IDAMUPZ（冰坝上游水位）：N(7,3) · 单位 m · 辅助 —— 冰坝上游的水位或水面距高程类型的高差，计量单位为m, 计至2位小数。\n- IDAMUPWPTN（冰坝上游水势）：C(1) · 辅助 —— 冰坝上游水位的变化趋势，水势及其代码应按表38确定。\n- ELTY（高程类型）：C(1) · 辅助 —— 冰坝上游水位的度量基准，高程类型及其代码应按表65确定。\n- IQPROP（冰流量性质）：C(1) · 辅助 —— 指明冰流量是否为日均冰流量，冰流量性质及其代码应按表66确定，其它为空值。\n\n枚举/代码表：1 平封为主；2 立封为主；1 文开；2 武开；3 半文半武开；0 稳定；1 增强；2 减弱；1 测站基面；2 堤顶；3 某特定居民点；4 某特定建筑物；5 保证水位；1 日均流冰量；2 最大流冰量	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0015"]	2026-12-24T03:26:24.614Z	rainwater-db-import	\N	\N	\N	\N
item_88597b81802d4d25bf0036cbe2400846	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_SOIL_R 土壤墒情表（实时信息类 (Real-time Information)）	表：ST_SOIL_R（土壤墒情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0016）\n主键：TM(1)，STCD(2)，EXKEY(3)\n关键字段：STCD、TM\n字段（16）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 土壤墒情观测的时间。\n- EXKEY（扩展关键字）：C(1) · 主键3 · 系统 —— 同6.8节中“扩展关键字”字段。\n- VTAVSLM（垂线平均含水量）：N(4,1) · 辅助 —— 土壤的垂线平均重量含水率(含水重/干土重×100(%))，计量单位为%，保留1位小数。\n- SRLSLM（表层含水量）：N(4,1) · 单位 % · 辅助 —— 表层土壤的重量含水率(含水重/干土重×100(%))，计量单位为%，保留1位小数。\n- SLM10（10cm深度含水量）：N(4,1) · 单位 % · 辅助 —— 计算方法与数据格式同“表层含水量”字段。\n- SLM20（20cm深度含水量）：N(4,1) · 单位 % · 辅助 —— 计算方法与数据格式同“表层含水量”字段。\n- SLM30（30cm深度含水量）：N(4,1) · 单位 % · 辅助 —— 计算方法与数据格式同“表层含水量”字段。\n- SLM40（40cm深度含水量）：N(4,1) · 单位 % · 辅助 —— 计算方法与数据格式同“表层含水量”字段。\n- SLM60（60cm深度含水量）：N(4,1) · 单位 % · 辅助 —— 计算方法与数据格式同“表层含水量”字段。\n- SLM80（80cm深度含水量）：N(4,1) · 单位 % · 辅助 —— 计算方法与数据格式同“表层含水量”字段。\n- SLM100（100cm深度含水量）：N(4,1) · 单位 % · 辅助 —— 计算方法与数据格式同“表层含水量”字段。\n- CRPTY（作物种类）：C(1) · 辅助 —— 观测土壤含水率地点的作物种类代码，作物种类及其代码应按表68确定。\n- CRPGRWPRD（作物生长期）：C(1) · 辅助 —— 观测地点作物的生长阶段，作物生长期及其代码应按表69确定。\n- HITRSN（作物水分状态）：C(1) · 辅助 —— 作物水分状态及其代码应按表70确定。\n- SLMMMT（土壤含水量测法）：C(1) · 辅助 —— *(详见文档原文)*\n\n枚举/代码表：1 小麦；5 大豆；2 玉米；6 油菜；3 棉花；7 烟草；4 谷子；0 白地	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0016"]	2026-12-24T03:26:24.622Z	rainwater-db-import	\N	\N	\N	\N
item_7b30c5a75bba419aaad8e1317825a614	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_GRW_R 地下水情表（实时信息类 (Real-time Information)）	表：ST_GRW_R（地下水情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0017）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（8）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报地下水情的水文测站编码。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 地下水情观测的时间。\n- GWBD（地下水埋深）：N(6,2) · 单位 m · 辅助 —— 地面某固定点至地下水水面的距离，计量单位为m，计至2位小数。\n- GWBDRMK（地下水埋深注解）：C(1) · 辅助 —— 补充说明不能用数值表示的地下水埋深的特殊情况，代码及其含义应按表73确定，当该字段具有非空值时，地下水埋深字段的值无意义。\n- SPQ（泉涌水流量）：N(9,3) · 单位 m3/s · 辅助 —— 所报时间泉水的涌水流量，计量单位为m3/s。\n- GWTMP（地下水水温）：N(4,1) · 单位 ℃ · 辅助 —— 指定时间的地下水的温度，计量单位为℃。\n- GWPTN（地下水水势）：C(1) · 辅助 —— 地下水水位变化趋势，水势及其代码应按表38确定。\n- SPQMMT（泉涌水流量测法）：C(1) · 辅助 —— 描述泉水涌水流量测验方法，测验方法及其代码应按表74确定。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0017"]	2026-12-24T03:26:24.630Z	rainwater-db-import	\N	\N	\N	\N
item_72effe45af7a461cabc0e695b0109f3f	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WGRW_R 地下水开采量表（实时信息类 (Real-time Information)）	表：ST_WGRW_R（地下水开采量表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0018）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（5）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报地下水情的水文测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 对水文要素进行统计的特定时段的截止时间或特定水情信息的指定报汛时间。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 用代码表示的对水文要素进行统计的标准时段长，根据标志时间和统计时段标志便可确定一个特定的统计时段，统计时段长及相应代码应按表76确定。\n- WLMIN（水井开采量）：N(11,4) · 单位 104m3 · 辅助 —— 指定统计时段内的水井开采量，计量单位为万m3，计至4位小数。\n- WLMINMT（水井开采量测法）：C(1) · 辅助 —— 水井开采量的测验方法，应按表74确定。\n\n枚举/代码表：1 一日；2 三日；3 一侯；4 一旬；5 一月；6 一年	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0018"]	2026-12-24T03:26:24.638Z	rainwater-db-import	\N	\N	\N	\N
item_940025d0e7e043d0bf6a8e162907aa15	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_PPTN_R 降水量表（实时信息类 (Real-time Information)）	表：ST_PPTN_R（降水量表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0001）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（7）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 降水量值的截止时间。\n- DRP（时段降水量）：N(5,1) · 单位 mm · 重要 —— 表示指定时段内的降水量，计量单位为mm。\n- INTV（时段长）：N(5,2) · 单位 h · 辅助 —— 描述测站所报时段降水量的统计时段长度，计量单位为h。\n- PDR（降水历时）：N(5,2) · 辅助 —— 描述指定时段的实际降雨时间。数据存储的格式是HH.NN，其中HH为小时数，取值为00～23；NN为分钟数，取值为01～59。当降水历时为整小时数时，可只列小时数。\n- DYP（日降水量）：N(5,1) · 单位 mm · 重要 —— 表示前一天8时至截至8时共计24h的累计降水量，计量单位为mm。\n- WTH（天气状况）：C(1) · 辅助 —— 时间字段截至时刻的天气状况，用代码表示。天气状况的代码应按表31确定取值。\n\n枚举/代码表：5 雪；6 雨夹雪；7 雨；8 阴；9 晴	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0001"]	2026-12-24T03:26:24.655Z	rainwater-db-import	\N	\N	\N	\N
item_8c4e538ca85c4f17be19ec50893361e5	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WSPAVSD_R 堰闸（泵）站时段均值表（实时信息类 (Real-time Information)）	表：ST_WSPAVSD_R（堰闸（泵）站时段均值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0020）\n主键：IDTM(1)，STCD(2)\n关键字段：STCD\n字段（7）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 对水文要素进行统计的特定时段的截止时间或特定水情信息的指定报汛时间。\n- STTDR（统计时段长）：N(5,2) · 重要 —— 水情均值计算时段长。取值同6.1节中的“降水历时”字段。\n- DRAVZ（时段平均水位）：N(7,3) · 单位 m · 辅助 —— 标志时间前若干时间（由统计时段长指定）内闸（站）上水位的平均值，计量单位为m。\n- DRAVQ（时段平均流量）：N(9,3) · 单位 m3/s · 辅助 —— 标志时间前若干时间（由统计时段长指定）内流量的平均值，计量单位为m3/s。\n- DRPW（时段引水量）：N(11,3) · 单位 m3 · 辅助 —— 标志时间前若干时间（由统计时段长指定）内的累计引水量，计量单位为m3。\n- DRDW（时段排水量）：N(11,3) · 单位 m3 · 辅助 —— 标志时间前若干时间（由统计时段长指定）内的累计排水量，计量单位为m3。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0020"]	2026-12-24T03:26:24.663Z	rainwater-db-import	\N	\N	\N	\N
item_e893f55bb3d241809091d8a27995b314	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVAV_R 河道水情多日均值表（实时信息类 (Real-time Information)）	表：ST_RVAV_R（河道水情多日均值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0021）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（5）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- AVZ（平均水位）：N(7,3) · 单位 m · 重要 —— 统计时段内（标志时间前若干天）水位的平均值，计量单位为m。\n- AVQ（平均流量）：N(9,3) · 单位 m3/s · 重要 —— 统计时段内（标志时间前若干天）的平均流量，计量单位为m3/s。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0021"]	2026-12-24T03:26:24.671Z	rainwater-db-import	\N	\N	\N	\N
item_744b1b9eeeb24e02ba29c6c41e9b6f2d	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RSVRAV_R 水库水情多日均值表（实时信息类 (Real-time Information)）	表：ST_RSVRAV_R（水库水情多日均值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0022）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（7）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指水库代表站的测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- AVRZ（平均库水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内库水位的平均值，计量单位为m。\n- AVINQ（平均入流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内入库流量的平均值，计量单位为m3/s。\n- AVOTQ（平均出流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内出库流量的平均值，计量单位为m3/s。\n- AVW（平均蓄水量）：N(9,3) · 单位 106 m3 · 辅助 —— 统计时段内蓄水量的平均值，计量单位为106 m3。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0022"]	2026-12-24T03:26:24.679Z	rainwater-db-import	\N	\N	\N	\N
item_11936105d20d45908eea9911bec20f35	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WASAV_R 堰闸（泵）站水情多日均值表（实时信息类 (Real-time Information)）	表：ST_WASAV_R（堰闸（泵）站水情多日均值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0023）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（6）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指堰闸代表站的测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- AVUPZ（平均闸上水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内闸上水位的平均值，计量单位为m。\n- AVDWZ（平均闸下水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内闸下水位的平均值，计量单位为m。\n- AVGTQ（平均过闸流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内过闸流量的平均值，计量单位为m3/s。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0023"]	2026-12-24T03:26:24.687Z	rainwater-db-import	\N	\N	\N	\N
item_c70b0bb3896f4c4dbffa2db06886bf3c	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_GRWAV_R 地下水情多日均值表（实时信息类 (Real-time Information)）	表：ST_GRWAV_R（地下水情多日均值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0026）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（6）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报地下水情的水文测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- AVGWBD（平均地下水埋深）：N(7,3) · 单位 m · 辅助 —— 统计时段内（标志时间前若干天）测站地下水埋深的平均值，计量单位为m，计至2位小数。\n- AVSPQ（平均泉涌流量）：N(7,3) · 单位 m3/s · 辅助 —— 统计时段内（标志时间前若干天）测站泉水涌水流量的平均值，计量单位为m3/s。\n- AVGWTMP（平均地下水水温）：N(3,1) · 单位 ℃ · 辅助 —— 统计时段内（标志时间前若干天）地下水水温的平均值，计量单位为℃。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0026"]	2026-12-24T03:26:24.711Z	rainwater-db-import	\N	\N	\N	\N
item_a2ee7b3e023148fba91e9cfe793a7dd3	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_ESTAT_R 蒸发量统计表（实时信息类 (Real-time Information)）	表：ST_ESTAT_R（蒸发量统计表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0027）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（4）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- ACCE（累计蒸发量）：N(6,1) · 单位 mm · 辅助 —— 统计时段内蒸发量累计值，计量单位为mm。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0027"]	2026-12-24T03:26:24.719Z	rainwater-db-import	\N	\N	\N	\N
item_176f031ff6774af9aad680c46754cbb9	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_PSTAT_R 降水量统计表（实时信息类 (Real-time Information)）	表：ST_PSTAT_R（降水量统计表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0028）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（4）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- ACCP（累计降水量）：N(6,1) · 单位 mm · 辅助 —— 统计时段内降水量累计值，只存储旬月降水量，日降水量存储于降水量表中，计量单位为mm。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0028"]	2026-12-24T03:26:24.727Z	rainwater-db-import	\N	\N	\N	\N
item_6e4c7b91971d43e5b50de645f660b901	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WDPSTAT_R 引排水量统计表（实时信息类 (Real-time Information)）	表：ST_WDPSTAT_R（引排水量统计表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0029）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（9）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- PPTMS（引水次数）：N(4) · 辅助 —— 统计时段内引水总次数。\n- ACCPW（累计引水量）：N(11,3) · 单位 104m3 · 辅助 —— 统计时段内通过测站测验断面的引水量总和，计量单位为104m3，计至3位小数。\n- PPHRS（引水时数）：N(6,2) · 辅助 —— 统计时段内实际的引水时间，其整数部分为小时数，小数部分为分钟数。分钟数为0时，可只填整数。\n- DRNTMS（排水次数）：N(4) · 辅助 —— 统计时段内排水总次数。\n- ACCDW（累计排水量）：N(11,3) · 单位 104m3 · 辅助 —— 统计时段内通过测站测验断面的排水量总和，计量单位为104m3，计至3位小数。\n- DRNHRS（排水时数）：N(6,2) · 辅助 —— 统计时段内实际的排水时间，其整数部分为小时数，小数部分为分钟数。分钟数为0时，可只填整数。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0029"]	2026-12-24T03:26:24.735Z	rainwater-db-import	\N	\N	\N	\N
item_6f683de6f0084e229bccccb74d6a2ffd	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_SNOW_R 降雪表（实时信息类 (Real-time Information)）	表：ST_SNOW_R（降雪表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0002）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（4）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 测验积雪情况的时间。\n- SNOWDEP（积雪深度）：N(3) · 单位 cm · 辅助 —— 地面积雪的厚度，计量单位为cm。\n- SNOWDEN（积雪密度）：N(3,2) · 单位 g/cm3 · 辅助 —— 地面积雪的密度，计量单位为g/cm3。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0002"]	2026-12-24T03:26:24.744Z	rainwater-db-import	\N	\N	\N	\N
item_1e8bfc5759b347258f408a143c057157	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_SEDRF_R 输沙输水总量表（实时信息类 (Real-time Information)）	表：ST_SEDRF_R（输沙输水总量表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0030）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（5）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报沙情的水文测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计标志时间”字段。\n- WRNF（输水总量）：N(11,3) · 单位 106m3 · 辅助 —— 统计时段内通过测站测验断面的总水量，计量单位为106m3，计至4位小数。\n- STW（输沙总量）：N(11,3) · 单位 104t · 辅助 —— 统计时段内测站测验断面的输沙量，计量单位为104t，计至4位小数。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0030"]	2026-12-24T03:26:24.753Z	rainwater-db-import	\N	\N	\N	\N
item_8a6f55f8c08e49a89cf7acf705573b5e	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WGRWSTAT_R 地下水开采量统计表（实时信息类 (Real-time Information)）	表：ST_WGRWSTAT_R（地下水开采量统计表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0031）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（4）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报地下水情的水文测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- ACCGDW（累计开采量）：N(5) · 单位 万m3 · 辅助 —— 统计时段内（标志时间前若干天）地下水开采量的累计值，计量单位为万m3，计至4位小数。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0031"]	2026-12-24T03:26:24.762Z	rainwater-db-import	\N	\N	\N	\N
item_7c9e317ed61b495a9708e2eb0ac9e22c	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVEVS_R 河道水情极值表（实时信息类 (Real-time Information)）	表：ST_RVEVS_R（河道水情极值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0032）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（11）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- HTZ（最高水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站的最高水位，计量单位为m。\n- LTZ（最低水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测情站的最低水位，计量单位为m。\n- MXQ（最大流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内测情站的最大流量，计量单位为m3/s。\n- MNQ（最小流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内测站的最小流量，计量单位为m3/s。\n- HTZTM（最高水位出现时间）：DATETIME · 重要 —— 最高水位发生的时间。\n- LTZTM（最低水位出现时间）：DATETIME · 重要 —— 最低水位发生的时间。\n- MXQTM（最大流量出现时间）：DATETIME · 重要 —— 最大流量发生的时间。\n- MNQTM（最小流量出现时间）：DATETIME · 重要 —— 最小流量发生的时间。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0032"]	2026-12-24T03:26:24.770Z	rainwater-db-import	\N	\N	\N	\N
item_70bde22c92a5450794ca007949cf7f65	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RSVREVS_R 水库水情极值表（实时信息类 (Real-time Information)）	表：ST_RSVREVS_R（水库水情极值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0033）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（19）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指水库代表站的测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- HTRZ（最高库水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内的最高库水位，计量单位为m。\n- LTRZ（最低库水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内的最低库水位，计量单位为m。\n- MXINQ（最大入库流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内的最大入库流量，计量单位为m3/s。\n- MNINQ（最小入库流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内的最小入库流量，计量单位为m3/s 。\n- MXOTQ（最大出库流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内的最大出库流量，计量单位为m3/s 。\n- MNOTQ（最小出库流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内的最小出库流量，计量单位为m3/s 。\n- MXW（最大蓄水量）：N(9,3) · 单位 106 m3 · 辅助 —— 统计时段内的最大蓄水量，计量单位为106 m3。\n- MNW（最小蓄水量）：N(9,3) · 单位 106 m3 · 辅助 —— 统计时段内的最小蓄水量，计量单位为106 m3。\n- HTRZTM（最高库水位出现时间）：DATETIME · 重要 —— 最高库水位发生的时间。\n- LTRZTM（最低库水位出现时间）：DATETIME · 重要 —— 最低库水位发生的时间。\n- MXINQTM（最大入库流量出现时间）：DATETIME · 重要 —— 最大入库流量发生的时间。\n- MNINQTM（最小入库流量出现时间）：DATETIME · 重要 —— 最小入库流量发生的时间。\n- MXOTQTM（最大出库流量出现时间）：DATETIME · 重要 —— 最大出库流量发生的时间。\n- MNOTQTM（最小出库流量出现时间）：DATETIME · 重要 —— *(详见文档原文)*\n- MXWTM（最大蓄水量出现时间）：DATETIME · 重要 —— 最大蓄水量发生的时间。\n- MNWTM（最小蓄水量出现时间）：DATETIME · 重要 —— 最小蓄水量发生的时间。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0033"]	2026-12-24T03:26:24.778Z	rainwater-db-import	\N	\N	\N	\N
item_0f1e9822fef14fef805b5187ed5e8916	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WASEVS_R 堰闸水情极值表（实时信息类 (Real-time Information)）	表：ST_WASEVS_R（堰闸水情极值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0034）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（15）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指堰闸水文测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- HTUPZ（最高闸上水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站的最高闸上水位，计量单位为m。\n- LTUPZ（最低闸上水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站的闸下最低水位，计量单位为m。\n- MXGTQ（最大过闸流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内通过测站闸门的最大流量，计量单位为m3/s。\n- MNGTQ（最小过闸流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内通过测站闸门的最小流量，计量单位为m3/s。\n- HTDWZ（最高闸下水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站的闸下最高水位，计量单位为m。\n- LTDWZ（最低闸下水位）：N(7,3) · 单位 m · 辅助 —— *(详见文档原文)*\n- HTUPZTM（最高闸上水位出现时间）：DATETIME · 重要 —— 最高闸前水位发生的时间。\n- LTUPZTM（最低闸上水位出现时间）：DATETIME · 重要 —— 最低闸前水位发生的时间。\n- MXGTQTM（最大过闸流量出现时间）：DATETIME · 重要 —— 最大过闸流量发生的时间。\n- MNGTQTM（最小过闸流量出现时间）：DATETIME · 重要 —— 最小过闸流量发生的时间。\n- HTDWZTM（最高闸下水位出现时间）：DATETIME · 重要 —— 闸下最高水位发生的时间。\n- LTDWZTM（最低闸下水位出现时间）：DATETIME · 重要 —— 闸下最低水位发生的时间。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0034"]	2026-12-24T03:26:24.786Z	rainwater-db-import	\N	\N	\N	\N
item_24f6f1ee3f7d4a28af4bbd2355987d72	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_PMEVS_R 泵站水情极值表（实时信息类 (Real-time Information)）	表：ST_PMEVS_R（泵站水情极值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0035）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（19）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指泵站测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- PPUPHTZ（站上最高水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站的站上水位最高值，计量单位为m。\n- PPUPLTZ（站上最低水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站的站上水位的最低值，计量单位为m。\n- PPDWHTZ（站下最高水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站的站下水位最高值，计量单位为m。\n- PPDWLTZ（站下最低水位）：N(7,3) · 单位 m · 辅助 —— 统计时段内测站的站下水位的最低值，计量单位为m。\n- MXPPQ（最大引水流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内测站的引水流量的最大值，计量单位为m3/s。\n- MNPPQ（最小引水流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内测站的引水流量的最小值，计量单位为m3/s。\n- MXDNQ（最大排水流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内测站的排水流量的最大值，计量单位为m3/s。\n- MNDNQ（最小排水流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内测站的排水流量的最小值，计量单位为m3/s。\n- PPUPHTZTM（站上最高水位出现时间）：DATETIME · 重要 —— 站上最高水位发生的时间。\n- PPUPLTZTM（站上最低水位出现时间）：DATETIME · 重要 —— 站上最低水位发生的时间。\n- PPDWHTZTM（站下最高水位出现时间）：DATETIME · 重要 —— 站下最高水位发生的时间。\n- PPDWLTZTM（站下最低水位出现时间）：DATETIME · 重要 —— 站下最低水位发生的时间。\n- MXPPQTM（最大引水流量出现时间）：DATETIME · 重要 —— 最大引水流量发生的时间。\n- MNPPQTM（最小引水流量出现时间）：DATETIME · 重要 —— 最小引水流量发生的时间。\n- MXDNQTM（最大排水流量出现时间）：DATETIME · 重要 —— 最大排水流量发生的时间。\n- MNDNQTM（最小排水流量出现时间）：DATETIME · 重要 —— 最小排水流量发生的时间。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0035"]	2026-12-24T03:26:24.794Z	rainwater-db-import	\N	\N	\N	\N
item_b27cff84a96b4347ae27b6b18da02177	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TIDEEVS_R 潮汐水情极值表（实时信息类 (Real-time Information)）	表：ST_TIDEEVS_R（潮汐水情极值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0036）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（9）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报潮汐水情的水文测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- HTTDZ（最高潮水位）：N(7,3) · 单位 m · 辅助 —— *(详见文档原文)*\n- LTTDZ（最低潮水位）：N(7,3) · 单位 m · 辅助 —— *(详见文档原文)*\n- MXWNDV（最大风速）：N(4,1) · 单位 m/s · 辅助 —— 统计时段内测站站的最大风速，计量单位为m/s 。\n- HTTDZTM（最高潮位出现时间）：DATETIME · 重要 —— 最高潮位发生的时间。\n- LTTDZTM（最低潮位出现时间）：DATETIME · 重要 —— 最低潮位发生的时间。\n- MXWNDVTM（最大风速出现时间）：DATETIME · 重要 —— 最大风速发生的时间。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0036"]	2026-12-24T03:26:24.802Z	rainwater-db-import	\N	\N	\N	\N
item_11d0a66eaabb4e36af0b210471839cd8	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TMPEVS_R 气温水温极值表（实时信息类 (Real-time Information)）	表：ST_TMPEVS_R（气温水温极值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0037）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（11）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报温度信息的水文测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- MXATMP（最高气温）：N(3,1) · 单位 ℃ · 辅助 —— 统计时段内气温最高值，计量单位为℃。\n- MNATMP（最低气温）：N(3,1) · 单位 ℃ · 辅助 —— 统计时段内气温最低值，计量单位为℃。\n- MXWTMP（最高水温）：N(3,1) · 单位 ℃ · 辅助 —— 统计时段内水温最高值，计量单位为℃。\n- MNWTMP（最低水温）：N(3,1) · 单位 ℃ · 辅助 —— 统计时段内水温最低值，计量单位为℃。\n- MXATMPTM（最高气温出现时间）：DATETIME · 重要 —— 最高气温的发生时间。\n- MNATMPTM（最低气温出现时间）：DATETIME · 重要 —— 最低气温的发生时间。\n- MXWTMPTM（最高水温出现时间）：DATETIME · 重要 —— 最高水温的发生时间。\n- MNWTMPTM（最低水温出现时间）：DATETIME · 重要 —— 最低水温的发生时间。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0037"]	2026-12-24T03:26:24.811Z	rainwater-db-import	\N	\N	\N	\N
item_34ce1001ebe44d809ea7704aba7bbc04	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_GRWEVS_R 地下水水情极值表（实时信息类 (Real-time Information)）	表：ST_GRWEVS_R（地下水水情极值表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0038）\n主键：IDTM(1)，STCD(2)，STTDRCD(3)\n关键字段：STCD\n字段（15）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报地下水情的水文测站编码。\n- IDTM（标志时间）：DATETIME · 主键1 · 辅助 —— 同6.18节中“标志时间”字段。\n- STTDRCD（统计时段标志）：C(1) · 主键3 · 辅助 —— 同6.18节中“统计时段标志”字段。\n- MXBD（最大埋深）：N(7,3) · 单位 m · 辅助 —— 统计时段内（标志时间前若干天）测站地下水埋深的最大值，计量单位为m，计至2位小数。\n- MNBD（最小埋深）：N(7,3) · 单位 m · 辅助 —— 统计时段内（标志时间前若干天）测站地下水埋深的最小值，计量单位为m，计至2位小数。\n- MXSPQ（最大泉涌流量）：N(9,3) · 单位 m3/s · 辅助 —— 统计时段内（标志时间前若干天）观测到的泉水涌水流量的最大值，计量单位为m3/s，计至3位小数。\n- MNSPQ（最小泉涌量）：N(9,3) · 单位 m3/s · 辅助 —— *(详见文档原文)*\n- MXGWTMP（最高地下水水温）：N(4,2) · 单位 ℃ · 辅助 —— 统计时段内（标志时间前若干天）观测到的地下水水温的最高值，计量单位为℃。\n- MNGWTMP（最低地下水水温）：N(4,2) · 单位 ℃ · 辅助 —— 统计时段内（标志时间前若干天）观测到的地下水水温的最低值，计量单位为℃。\n- MXBDTM（最大埋深出现时间）：DATETIME · 重要 —— 测站地下水埋深最大值的出现时间。\n- MNBDTM（最小埋深出现时间）：DATETIME · 重要 —— 测站地下水埋深最小值的出现时间。\n- MXSPQTM（最大泉涌流量出现时间）：DATETIME · 重要 —— *(详见文档原文)*\n- MNSPQTM（最小泉涌流量出现时间）：DATETIME · 重要 —— *(详见文档原文)*\n- MXGWTMPTM（最高地下水水温出现时间）：DATETIME · 重要 —— 测站地下水水温最高值的出现时间。\n- MNGWTMPTM（最低地下水水温出现时间）：DATETIME · 重要 —— 测站地下水水温最低值的出现时间。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0038"]	2026-12-24T03:26:24.819Z	rainwater-db-import	\N	\N	\N	\N
item_28d351f274aa4842a01f2bf1d1147105	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_HAIL_R 冰雹表（实时信息类 (Real-time Information)）	表：ST_HAIL_R（冰雹表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0003）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（4）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 冰雹停止的时间。\n- HPD（雹粒直径）：N(3) · 单位 mm · 辅助 —— 目估或测量的冰雹雹粒的直径，计量单位为mm，计至整数位。\n- HLDR（降雹历时）：N(5,2) · 辅助 —— 降雹的持续时间。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0003"]	2026-12-24T03:26:24.828Z	rainwater-db-import	\N	\N	\N	\N
item_c8e55803fcc841dcbe167f438cd22b40	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_DAYEV_R 日蒸发量表（实时信息类 (Real-time Information)）	表：ST_DAYEV_R（日蒸发量表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0004）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（4）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 日蒸发量的测验截止时间。\n- EPTP（蒸发器类型）：C(1) · 辅助 —— 描述测验日蒸发量所使用设备的类型，蒸发器类型及其代码应按表35确定。\n- DYE（日蒸发量）：N(5,1) · 单位 mm · 辅助 —— 时间字段所代表时间之前一天（24h）的蒸发量，计量单位为mm。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0004"]	2026-12-24T03:26:24.837Z	rainwater-db-import	\N	\N	\N	\N
item_7c5e356999c6404b8bfe21bd55eb6e20	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RIVER_R 河道水情表（实时信息类 (Real-time Information)）	表：ST_RIVER_R（河道水情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0005）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（12）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 水情发生的时间。\n- Z（水位）：N(7,3) · 单位 m · 重要 —— 测站断面相应时间的水位，计量单位为m。\n- Q（流量）：N(9,3) · 单位 m3/s · 重要 —— 测站测验断面相应时间通过的流量，计量单位为m3/s。\n- XSA（断面过水面积）：N(9,3) · 单位 m2 · 辅助 —— 流量通过时相应的过流面积，计量单位为m2，计至三位小数。\n- XSAVV（断面平均流速）：N(5,3) · 单位 m/s · 辅助 —— 给定时间河道水文站实测流量时所测得的测验断面平均流速, 计量单位为m/s。\n- XSMXV（断面最大流速）：N(5,3) · 单位 m/s · 辅助 —— 给定时间河道水文站实测流量时所测得的测验断面最大点流速, 计量单位为m/s。\n- FLWCHRCD（河水特征码）：C(1) · 辅助 —— 给定时间河道洪水起涨、流向、干枯、断流和峰值等特征的描述代码，河水特征及其代码应按表37确定。\n- WPTN（水势）：C(1) · 辅助 —— 河道洪水水位的涨落信息，水势及其代码应按表38确定。\n- MSQMT（测流方法）：C(1) · 辅助 —— 流量的施测方法，测流方法及其代码应按表39确定。\n- MSAMT（测积方法）：C(1) · 辅助 —— 过流断面面积的测量方法，测积方法及其代码应按表40确定。\n- MSVMT（测速方法）：C(1) · 辅助 —— 水流速度的测量方法，测速方法及其代码应按表41确定。\n\n枚举/代码表：1 干涸；2 断流；3 流向不定；4 逆流；5 起涨；6 洪峰；4 落；5 涨；6 平；1 水位流量关系曲线；2 浮标及溶液测流法；3 流速仪及量水建筑物；4 估算法；5 ADCP；6 电功率反推法；9 其它方法；1 水位面积关系曲线；2 测深杆或测深锤、铅鱼；3 回声测深仪；5 ADCP；9 其它方法；1 流速仪；2 浮标法；3 声学法；5 ADCP；9 其它方法	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0005"]	2026-12-24T03:26:24.846Z	rainwater-db-import	\N	\N	\N	\N
item_82fc3b7afd944560b5fc743f8191968f	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RSVR_R 水库水情表（实时信息类 (Real-time Information)）	表：ST_RSVR_R（水库水情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0006）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（11）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指报送水库水情信息代表站的测站编码。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 同6.5节中“时间”字段。\n- RZ（库上水位）：N(7,3) · 单位 m · 重要 —— *(详见文档原文)*\n- INQ（入库流量）：N(9,3) · 单位 m3/s · 重要 —— 汇入水库的流量总和，计量单位为m3/s。\n- W（蓄水量）：N(9,3) · 单位 106m3 · 重要 —— 水库测站所代表的水库蓄水量，计量单位为106m3。\n- BLRZ（库下水位）：N(7,3) · 单位 m · 辅助 —— 相应时间的库（坝）下水位，计量单位为m。\n- OTQ（出库流量）：N(9,3) · 单位 m3/s · 辅助 —— 单位时间内通过各输水设备下泄的水量之和，计量单位为m3/s。\n- RWCHRCD（库水特征码）：C(1) · 辅助 —— 库内水位起涨、洪峰等特征信息，同6.5节中“河水特征码”字段。\n- RWPTN（库水水势）：C(1) · 辅助 —— 水库坝前水位的变化趋势，同6.5节中“河水水势”字段。\n- INQDR（入流时段长）：N(5,2) · 辅助 —— 反推入库流量时所采用的时段长度。\n- MSQMT（测流方法）：C(1) · 辅助 —— 水库入库流量的测验方法，同6.5节中“测流方法”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0006"]	2026-12-24T03:26:24.855Z	rainwater-db-import	\N	\N	\N	\N
item_4be35511f4714f538d5d71292cf052cd	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_WAS_R 堰闸水情表（实时信息类 (Real-time Information)）	表：ST_WAS_R（堰闸水情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0007）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（9）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指堰闸代表站的测站编码。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 同6.5节中“时间”字段。\n- UPZ（闸上水位）：N(7,3) · 单位 m · 辅助 —— 闸上或闸上游的水位，计量单位为m。\n- DWZ（闸下水位）：N(7,3) · 单位 m · 辅助 —— 闸上或闸下游的水位，计量单位为m。\n- TGTQ（总过闸流量）：N(9,3) · 单位 m3/s · 辅助 —— 通过该闸所有闸门下泄的流量总和，计量单位为m3/s。\n- SWCHRCD（闸水特征码）：C(1) · 辅助 —— 闸坝上游洪水起涨、流向、峰值和干枯等特征信息，同6.5节中“河水特征码”字段。\n- SUPWPTN（闸上水势）：C(1) · 辅助 —— 闸门上游水位的变化趋势，同6.5节中“水势”字段。\n- SDWWPTN（闸下水势）：C(1) · 辅助 —— 闸门下游水位的变化趋势，同6.5节中“水势”字段。\n- MSQMT（测流方法）：C(1) · 辅助 —— 过闸流量的测验方法，同6.5节中“测流方法”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0007"]	2026-12-24T03:26:24.863Z	rainwater-db-import	\N	\N	\N	\N
item_5840a0590609421584494da1ab2095fa	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_GATE_R 闸门启闭情况表（实时信息类 (Real-time Information)）	表：ST_GATE_R（闸门启闭情况表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0008）\n主键：TM(1)，STCD(2)，EXKEY(3)\n关键字段：STCD、TM\n字段（9）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 同6.5节中“时间”字段。\n- EXKEY（扩展关键字）：C(1) · 主键3 · 系统 —— 为了保存测站报送的同一时间发生的多种（组）水情信息而特别设计的字段，扩展关键字按ASCII码表表中@、A到Z顺序使用。\n- EQPTP（设备类别）：C(2) · 辅助 —— 指闸门的输水设备的类别，设备类别及其代码应按表45确定。\n- EQPNO（设备编号）：C(2) · 辅助 —— 输水设备的编号。\n- GTOPNUM（开启孔数）：N(3) · 辅助 —— 设备类别及设备编号所指定的闸门的开启孔数。\n- GTOPHGT（开启高度）：N(5,2) · 单位 m · 辅助 —— 设备类别及设备编号所指定的闸门的开启高度，计量单位为m，计至2位小数。当发生闸门全关、闸门全开、闸门提出水面等特征状态时，分别用444、999、888表示。\n- GTQ（过闸流量）：N(9,3) · 单位 m3/s · 辅助 —— 流过设备类别及设备编号所指定的闸门的流量，计量单位为m3/s。\n- MSQMT（测流方法）：C(1) · 辅助 —— 过闸流量的测验方法，同6.5节中“测流方法”字段。\n\n枚举/代码表：0 非常溢洪道；1 正常溢洪道；2 泄洪洞；3 灌溉设备；4 发电设备；5 供水设备；6 排沙孔；7 船闸；8 调水；9 其它设备	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0008"]	2026-12-24T03:26:24.871Z	rainwater-db-import	\N	\N	\N	\N
item_fa5ca5edc0a1472d8acb56958b893674	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_PUMP_R 泵站水情表（实时信息类 (Real-time Information)）	表：ST_PUMP_R（泵站水情表）\n类别：实时信息类 (Real-time Information)（表编号 ST_002_0009）\n主键：TM(1)，STCD(2)\n关键字段：STCD、TM\n字段（12）：\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段。\n- TM（时间）：DATETIME · 主键1 · 关键 —— 同6.5节中“时间”字段。\n- PPUPZ（站上水位）：N(7,3) · 单位 m · 辅助 —— 泵站上游的水位。\n- PPDWZ（站下水位）：N(7,3) · 单位 m · 辅助 —— 泵站下游的水位。\n- OMCN（开机台数）：N(3) · 辅助 —— 指定时间泵站正在运行的抽水机的台数。\n- OMPWR（开机功率）：N(5) · 单位 kW · 辅助 —— 指定时间泵站正在运行的抽水机的功率总和，计量单位为kW。\n- PMPQ（抽水流量）：N(7,3) · 单位 m3/s · 辅助 —— 指定时间泵站正在运行的所有抽水机抽水流量的总和或泄水设备泄水流量的总和，计量单位为m3/s。\n- PPWCHRCD（站水特征码）：C(1) · 辅助 —— 泵站水情的起涨、洪峰等水流特征，同6.5节中“河水特征码“字段。\n- PPUPWPTN（站上水势）：C(1) · 辅助 —— 泵站上游水位的变化趋势，同6.5节中“水势”字段。\n- PPDWWPTN（站下水势）：C(1) · 辅助 —— 泵站下游水位的变化趋势，同6.5节中“水势”字段。\n- MSQMT（测流方法）：C(1) · 辅助 —— 过站流量的测验方法，同6.5节中“测流方法”字段。\n- PDCHCD（引排特征码）：C(1) · 辅助 —— 描述抽水站所报流量的引排类型，引排特征及其代码应按表47确定。\n\n枚举/代码表：1 引水；0 排水	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_002_0009"]	2026-12-24T03:26:24.879Z	rainwater-db-import	\N	\N	\N	\N
item_389d9d63a53444f987482bd2ed9daffe	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_FORECASTC_F 水情预报成果注释表（预报信息类 (Forecast Information)）	表：ST_FORECASTC_F（水情预报成果注释表）\n类别：预报信息类 (Forecast Information)（表编号 ST_003_0001）\n主键：STCD(1)，UNITNAME(2)，PLCD(3)，FYMDH(4)，IYMDH(5)\n关键字段：STCD\n字段（7）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段，本表指被预报的测站编码。\n- UNITNAME（预报单位）：C(30) · 主键2 · 辅助 —— 发布本次预报的单位名称或代码。\n- PLCD（方案代码）：C(20) · 主键3 · 辅助 —— 用于描述发布本次预报所采用的方案编码。\n- FYMDH（依据时间）：DATETIME · 主键4 · 辅助 —— 预报制作所依据的实时资料的最新时间。\n- IYMDH（发布时间）：DATETIME · 主键5 · 辅助 —— 发布预报的时间，精确到秒。\n- WNSTATUS（告警状态）：C(1) · 辅助 —— 本次预报所代表的提示性标志，根据预报值与基本信息或河道（库湖）防洪指标确定告警值，告警状态代码及其含义应按表98确定。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1.5中“备注”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_003_0001"]	2026-12-24T03:26:24.887Z	rainwater-db-import	\N	\N	\N	\N
item_37eea5f4f4da4e3fa1e0105a68ffdb1a	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_FORECAST_F 水情预报成果表（预报信息类 (Forecast Information)）	表：ST_FORECAST_F（水情预报成果表）\n类别：预报信息类 (Forecast Information)（表编号 ST_003_0002）\n主键：STCD(1)，UNITNAME(2)，PLCD(3)，FYMDH(4)，IYMDH(5)，YMDH(6)\n关键字段：STCD\n字段（8）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同7.1节中“测站编码”字段。\n- UNITNAME（预报单位）：C(30) · 主键2 · 辅助 —— 同7.1节中“预报单位”字段。\n- PLCD（方案代码）：C(20) · 主键3 · 辅助 —— 同7.1节中“方案代码”字段。\n- FYMDH（依据时间）：DATETIME · 主键4 · 辅助 —— 同7.1节中“依据时间”字段。\n- IYMDH（发布时间）：DATETIME · 主键5 · 辅助 —— 同7.1节中“发布时间”字段。\n- YMDH（发生时间）：DATETIME · 主键6 · 辅助 —— 预报的水文要素发生时间。\n- Z（预报水位）：N(7,3) · 单位 m · 重要 —— 预报站点在预报发生时间的水位预报值，计量单位为m。\n- Q（预报流量）：N(9,3) · 单位 m3/s · 重要 —— 预报站点在预报发生时间的流量（水库入库流量）预报值，计量单位为m3/s。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_003_0002"]	2026-12-24T03:26:24.896Z	rainwater-db-import	\N	\N	\N	\N
item_7c6876331ce845b78c43a10719541611	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_REGLAT_F 调度预报成果表（预报信息类 (Forecast Information)）	表：ST_REGLAT_F（调度预报成果表）\n类别：预报信息类 (Forecast Information)（表编号 ST_003_0003）\n主键：STCD(1)，UNITNAME(2)，PLCD(3)，FYMDH(4)，IYMDH(5)，YMDH(6)\n关键字段：STCD\n字段（9）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同7.1节中“测站编码”字段。\n- UNITNAME（预报单位）：C(30) · 主键2 · 辅助 —— 同7.1节中“预报单位”字段。\n- PLCD（方案代码）：C(20) · 主键3 · 辅助 —— 同7.1节中“方案代码”字段。\n- FYMDH（依据时间）：DATETIME · 主键4 · 辅助 —— 同7.1节中“依据时间”字段。\n- IYMDH（发布时间）：DATETIME · 主键5 · 辅助 —— 同7.1节中“发布时间”字段。\n- YMDH（发生时间）：DATETIME · 主键6 · 辅助 —— 同7.2节中“发生时间”字段。\n- Z（预报水位）：N(7,3) · 单位 m · 重要 —— 相应站点在预报发生时间的水位预报值，计量单位为m。\n- W（预报蓄水量）：N(9,3) · 单位 106m3 · 重要 —— 相应站点在预报发生时间的蓄水量预报值，计量单位为106m3。\n- OTQ（预报出流）：N(9,3) · 单位 m3/s · 辅助 —— 指定站点在预报发生时间的出库流量预报值，计量单位为m3/s。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_003_0003"]	2026-12-24T03:26:24.905Z	rainwater-db-import	\N	\N	\N	\N
item_a6dba46ffbfb4786bfeceab566897a95	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TDFR_F 潮位预报成果表（预报信息类 (Forecast Information)）	表：ST_TDFR_F（潮位预报成果表）\n类别：预报信息类 (Forecast Information)（表编号 ST_003_0004）\n主键：STCD(1)，UNITNAME(2)，PLCD(3)，FYMDH(4)，IYMDH(5)，YMDH(6)\n关键字段：STCD\n字段（9）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同7.1节中“测站编码”字段。\n- UNITNAME（预报单位）：C(30) · 主键2 · 辅助 —— 同7.1节中“预报单位”字段。\n- PLCD（方案代码）：C(20) · 主键3 · 辅助 —— *(详见文档原文)*\n- FYMDH（预报时间）：DATETIME · 主键4 · 辅助 —— *(详见文档原文)*\n- IYMDH（发布时间）：DATETIME · 主键5 · 辅助 —— 同7.1节中“发布时间”字段。\n- YMDH（发生时间）：DATETIME · 主键6 · 辅助 —— 同7.2节中“发生时间”字段。\n- TDZ（预报潮位）：N(7,3) · 单位 m · 辅助 —— 站点在预报发生时间时的综合潮水位预报值，计量单位为m。\n- STRMSRG（预报增水）：N(7,3) · 单位 m · 辅助 —— 站点在预报发生时间时的增水预报值，计量单位为m。\n- HLTDMK（高低潮标志）：C(1) · 辅助 —— 同6.10节中“高低潮标志”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_003_0004"]	2026-12-24T03:26:24.913Z	rainwater-db-import	\N	\N	\N	\N
item_4db0d3d6ae4b4f16bbeab9f04068236a	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_ASTROTD_F 天文潮预报成果表（预报信息类 (Forecast Information)）	表：ST_ASTROTD_F（天文潮预报成果表）\n类别：预报信息类 (Forecast Information)（表编号 ST_003_0005）\n主键：STCD(1)，YMDH(2)\n关键字段：STCD\n字段（3）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同7.1节中“测站编码”字段。\n- YMDH（发生时间）：DATETIME · 主键2 · 辅助 —— 同7.2节中“发生时间”字段。\n- TDZ（预报天文潮位）：N(7,3) · 单位 m · 辅助 —— 站点在预报发生时间时的天文潮水位预报值，计量单位为m。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_003_0005"]	2026-12-24T03:26:24.922Z	rainwater-db-import	\N	\N	\N	\N
item_dd9c368d795540c29e26b85284ffd31f	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_SEDFR_F 含沙量预报表（预报信息类 (Forecast Information)）	表：ST_SEDFR_F（含沙量预报表）\n类别：预报信息类 (Forecast Information)（表编号 ST_003_0006）\n主键：STCD(1)，UNITNAME(2)，PLCD(3)，FYMDH(4)，IYMDH(5)，YMDH(6)\n关键字段：STCD\n字段（8）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 报送沙情的测站编码。\n- UNITNAME（预报单位）：C(30) · 主键2 · 辅助 —— 同7.1节中“预报单位”字段。\n- PLCD（方案代码）：C(20) · 主键3 · 辅助 —— 同7.1节中“方案代码”字段。\n- FYMDH（依据时间）：DATETIME · 主键4 · 辅助 —— 同7.1节中“依据时间”字段。\n- IYMDH（发布时间）：DATETIME · 主键5 · 辅助 —— 同7.1节中“发布时间”字段。\n- YMDH（发生时间）：DATETIME · 主键6 · 辅助 —— 同7.2节中“发生时间”字段.\n- FS（预报含沙量）：N(9,3) · 单位 kg/m3 · 辅助 —— 指定站点在预报发生时间的含沙量，计量单位为kg/m3。\n- SCHRCD（含沙特征码）：C(1) · 辅助 —— 同6.12节中含沙特征码字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_003_0006"]	2026-12-24T03:26:24.930Z	rainwater-db-import	\N	\N	\N	\N
item_89247846320e44d28b6c1d635cc7f6cb	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_ICEFR_F 冰情预报表（预报信息类 (Forecast Information)）	表：ST_ICEFR_F（冰情预报表）\n类别：预报信息类 (Forecast Information)（表编号 ST_003_0007）\n主键：STCD(1)，UNITNAME(2)，PLCD(3)，FYMDH(4)，IYMDH(5)，YMDH(6)，EXKEY(7)\n关键字段：STCD\n字段（14）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 报送冰情的测站编码。\n- UNITNAME（预报单位）：C(30) · 主键2 · 辅助 —— 同7.1节中“预报单位”字段。\n- PLCD（方案代码）：C(20) · 主键3 · 辅助 —— 同7.1节中“方案代码”字段。\n- FYMDH（依据时间）：DATETIME · 主键4 · 辅助 —— 同7.1节中“依据时间”字段。\n- IYMDH（发布时间）：DATETIME · 主键5 · 辅助 —— 同7.1节中“发布时间”字段。\n- YMDH（发生时间）：DATETIME · 主键6 · 辅助 —— 同7.2节中“发生时间“字段.\n- EXKEY（扩展关键字）：C(1) · 主键7 · 系统 —— 同6.8节中“扩展关键字”字段。\n- FICD（预报冰情现象号）：C(2) · 辅助 —— *(详见文档原文)*\n- FIRPSTN（预报冰情位置）：C(1) · 辅助 —— 预报的冰情现象相对于指定站点的位置，应按表59确定。\n- FRLDSTN（预报相对距离）：N(3,1) · 单位 km · 辅助 —— 预报的冰情现象距指定站点的河段长度，同6.14节中“相对距离”字段，计量单位为km。\n- FITHK（预报冰厚）：N(4,1) · 单位 cm · 辅助 —— 预报的冰情现象中的结冰厚度，计量单位为cm，计至1位小数。\n- ITHKCD（冰厚种类码）：C(1) · 辅助 —— 补充说明预报冰厚的特征。冰厚种类及其代码应按表105确定。\n- FIQ（预报冰流量）：N(9,3) · 单位 m3/s · 辅助 —— 预报的冰流量，计量单位为m3/s，计至3位小数。\n- IQPROP（冰流量性质）：C(1) · 辅助 —— 补充说明预报流冰量的特征，同6.15节中“冰流量性质”字段。\n\n枚举/代码表：1 断面平均冰厚；2 断面最大冰厚	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_003_0007"]	2026-12-24T03:26:24.938Z	rainwater-db-import	\N	\N	\N	\N
item_60623472b77945acbe5c5d7fdab79f15	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_PDDMYAV_S 日降水量均值表（统计信息类 (Statistical Information)）	表：ST_PDDMYAV_S（日降水量均值表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0001）\n主键：STCD(1)，MNTH(2)，DAY(3)\n关键字段：STCD\n字段（9）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- MNTH（月份）：N(2) · 主键2 · 辅助 —— 用于指定系列的统计月份，取值范围为1～12。\n- DAY（日期）：N(2) · 主键3 · 辅助 —— 用于指定系列的统计日期，取值范围为1～31。\n- MYDAVP（多年平均日降水量）：N(5,1) · 单位 mm · 辅助 —— 多年统计系列中指定月份和日期日降水量的算术平均值，计量单位为mm。\n- BGYR（开始年份）：N(4) · 辅助 —— 同5.12节中“开始年份”字段。\n- EDYR（结束年份）：N(4) · 辅助 —— 同5.12节中“结束年份”字段。\n- STTYRNUM（统计年数）：N(4) · 辅助 —— 参加统计平均值的年数。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0001"]	2026-12-24T03:26:24.946Z	rainwater-db-import	\N	\N	\N	\N
item_7c889545a6774451963ee9df3b6df2ca	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_PDMMYSQ_S 旬月降水量系列表（统计信息类 (Statistical Information)）	表：ST_PDMMYSQ_S（旬月降水量系列表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0002）\n主键：STCD(1)，YR(2)，MNTH(3)，PRDTP(4)\n关键字段：STCD\n字段（6）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- YR（年份）：N(4) · 主键2 · 辅助 —— 用于指定信息发生的年份。\n- MNTH（月份）：N(2) · 主键3 · 辅助 —— 同8.1节中“月份”字段。\n- PRDTP（旬月标示）：N(1) · 主键4 · 辅助 —— 用于区分系列的统计时段是全月或上、中、下旬的代码，代码及其含义应按表108确定。\n- ACCP（累计降水量）：N(5,1) · 单位 mm · 辅助 —— 测站相应时段的累计降水量值，计量单位为mm。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0002"]	2026-12-24T03:26:24.955Z	rainwater-db-import	\N	\N	\N	\N
item_614724fa22ef42abba1387f622567480	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_PDMMYAV_S 旬月降水量均值表（统计信息类 (Statistical Information)）	表：ST_PDMMYAV_S（旬月降水量均值表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0003）\n主键：STCD(1)，MNTH(2)，PRDTP(3)\n关键字段：STCD\n字段（9）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- MNTH（月份）：N(2) · 主键2 · 辅助 —— 同8.1节中“月份”字段。\n- PRDTP（旬月标示）：N(1) · 主键3 · 辅助 —— 同8.2节中“旬月标示”字段。\n- MYMAVP（多年平均旬月降水量）：N(5,1) · 单位 mm · 辅助 —— 指定站旬月降水量多年系列的算术平均值，计量单位为mm。\n- BGYR（开始年份）：N(4) · 辅助 —— 同5.12节中“开始年份”字段。\n- EDYR（结束年份）：N(4) · 辅助 —— 同5.12节中“结束年份”字段。\n- STTYRNUM（统计年数）：N(4) · 辅助 —— 同8.1节中“统计年数”字段。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0003"]	2026-12-24T03:26:24.963Z	rainwater-db-import	\N	\N	\N	\N
item_6c227c27dc6a48fc94cec7a4fcf87677	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVDAYMYAV_S 水位流量多年日平均统计表（统计信息类 (Statistical Information)）	表：ST_RVDAYMYAV_S（水位流量多年日平均统计表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0004）\n主键：STCD(1)，MNTH(2)，DAY(3)\n关键字段：STCD\n字段（10）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- MNTH（月份）：N(2) · 主键2 · 辅助 —— 同8.1节中“月份”字段。\n- DAY（日期）：N(2) · 主键3 · 辅助 —— 同8.1节中“日期”字段。\n- MYDAVZ（多年日平均水位）：N(7,3) · 单位 m · 辅助 —— 多年系列中指定月份和日期的平均水位的算术平均值，计量单位为m。\n- MYDAVQ（多年日平均流量）：N(9,3) · 单位 m3/s · 辅助 —— 多年系列中指定月份和日期的平均流量的算术平均值，计量单位为m3/s。\n- BGYR（开始年份）：N(4) · 辅助 —— 同5.12节中“开始年份”字段。\n- EDYR（结束年份）：N(4) · 辅助 —— 同5.12节中“结束年份”字段。\n- STTYRNUM（统计年数）：N(4) · 辅助 —— 同8.1节中“统计年数”字段。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0004"]	2026-12-24T03:26:24.971Z	rainwater-db-import	\N	\N	\N	\N
item_8bb1ab41867447a9ac47fec6d68d06f4	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVDMMYSQ_S 水位流量旬月均值系列表（统计信息类 (Statistical Information)）	表：ST_RVDMMYSQ_S（水位流量旬月均值系列表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0005）\n主键：STCD(1)，YR(2)，MNTH(3)，PRDTP(4)\n关键字段：STCD\n字段（7）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- YR（年份）：N(4) · 主键2 · 辅助 —— 同8.2节中“年份”字段。\n- MNTH（月份）：N(2) · 主键3 · 辅助 —— 同8.1节中“月份”字段。\n- PRDTP（旬月标示）：N(1) · 主键4 · 辅助 —— 同8.2节“中旬月标示”字段。\n- AVZ（旬月平均水位）：N(7,3) · 单位 m · 重要 —— 相应月份（旬）的平均水位，计量单位为m。\n- AVQ（旬月平均流量）：N(9,3) · 单位 m3/s · 重要 —— *(详见文档原文)*\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0005"]	2026-12-24T03:26:24.978Z	rainwater-db-import	\N	\N	\N	\N
item_9d18013742b4434d99d7ae24b959069c	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVDMMYAV_S 水位流量多年旬月平均统计表（统计信息类 (Statistical Information)）	表：ST_RVDMMYAV_S（水位流量多年旬月平均统计表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0006）\n主键：STCD(1)，MNTH(2)，PRDTP(3)\n关键字段：STCD\n字段（10）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- MNTH（月份）：N(2) · 主键2 · 辅助 —— 同8.1节中“月份”字段。\n- PRDTP（旬月标示）：N(1) · 主键3 · 辅助 —— 同8.2节中“旬月标示”字段。\n- MYMAVZ（多年旬月平均水位）：N(7,3) · 单位 m · 辅助 —— 多年系列中指定月份（旬）的平均水位的算术平均值，计量单位为m。\n- MYMAVQ（多年旬月平均流量）：N(9,3) · 单位 m3/s · 辅助 —— 多年系列中指定月份（旬）的平均流量的算术平均值，计量单位为m3/s。\n- BGYR（开始年份）：N(4) · 辅助 —— 同5.12节中“开始年份”字段。\n- EDYR（结束年份）：N(4) · 辅助 —— 同5.12节中“结束年份”字段。\n- STTYRNUM（统计年数）：N(4) · 辅助 —— 同8.1节中“统计年数”字段。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注“字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0006"]	2026-12-24T03:26:24.987Z	rainwater-db-import	\N	\N	\N	\N
item_f6541f9a2c91488bb2796688c623dcfc	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVDMEVSQ_S 水位流量旬月极值系列表（统计信息类 (Statistical Information)）	表：ST_RVDMEVSQ_S（水位流量旬月极值系列表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0007）\n主键：STCD(1)，YR(2)，MNTH(3)，PRDTP(4)\n关键字段：STCD\n字段（13）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- YR（年份）：N(4) · 主键2 · 辅助 —— 同8.2节中“年份”字段。\n- MNTH（月份）：N(2) · 主键3 · 辅助 —— 同8.1节中“月份”字段。\n- PRDTP（旬月标示）：N(1) · 主键4 · 辅助 —— 同8.2节中“旬月标示”字段。\n- HTZ（最高水位）：N(7,3) · 单位 m · 辅助 —— 多年系列中历年旬月的最高水位，计量单位为m。\n- HTZTM（最高水位出现时间）：DATETIME · 重要 —— 最高水位发生的时间。\n- MXQ（最大流量）：N(9,3) · 单位 m3/s · 辅助 —— 多年系列中历年旬月的最大流量，计量单位为m3/s。\n- MXQTM（最大流量出现时间）：DATETIME · 重要 —— 最大流量发生的时间。\n- LTZ（最低水位）：N(7,3) · 单位 m · 辅助 —— 多年系列中历年旬月的最低水位，计量单位为m。\n- LTZTM（最低水位出现时间）：DATETIME · 重要 —— 最低水位发生的时间。\n- MNQ（最小流量）：N(9,3) · 单位 m3/s · 辅助 —— 多年系列中历年旬月的最小流量，计量单位为m3/s。\n- MNQTM（最小流量出现时间）：DATETIME · 重要 —— 最小流量发生的时间。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0007"]	2026-12-24T03:26:24.995Z	rainwater-db-import	\N	\N	\N	\N
item_1d39f89d7b3445929643ada0a4aa9074	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RVYEVSQ_S 水位流量年极值系列表（统计信息类 (Statistical Information)）	表：ST_RVYEVSQ_S（水位流量年极值系列表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0008）\n主键：STCD(1)，YR(2)\n关键字段：STCD\n字段（11）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- YR（年份）：N(4) · 主键2 · 辅助 —— 同8.2节中“年份”字段。\n- HTZ（最高水位）：N(7,3) · 辅助 —— 多年系列的年最高水位，计量单位为m。\n- HTZTM（最高水位出现时间）：DATETIME · 重要 —— 最高水位发生的时间。\n- MXQ（最大流量）：N(9,3) · 辅助 —— 多年系列的年最大流量，计量单位为m3/s。\n- MXQTM（最大流量出现时间）：DATETIME · 重要 —— 最大流量发生的时间。\n- LTZ（最低水位）：N(7,3) · 辅助 —— 多年系列的年最低水位，计量单位为m。\n- LTZTM（最低水位出现时间）：DATETIME · 重要 —— 最低水位发生的时间。\n- MNQ（最小流量）：N(9,3) · 辅助 —— 多年系列的年最小流量，计量单位为m3/s。\n- MNQTM（最小流量出现时间）：DATETIME · 重要 —— 最小流量发生的时间。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0008"]	2026-12-24T03:26:25.003Z	rainwater-db-import	\N	\N	\N	\N
item_cc4c5b32b7cb4b7b995e84b559d8e96e	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_RSVRMYAV_S 库（湖）蓄水量多年日均值统计表（统计信息类 (Statistical Information)）	表：ST_RSVRMYAV_S（库（湖）蓄水量多年日均值统计表）\n类别：统计信息类 (Statistical Information)（表编号 ST_004_0009）\n主键：STCD(1)，MNTH(2)，DAY(3)\n关键字段：STCD\n字段（9）：\n- STCD（测站编码）：C(8) · 主键1 · 关键 —— 同5.1节中“测站编码”字段。\n- MNTH（月份）：N(2) · 主键2 · 辅助 —— 同8.1节中“月份”字段。\n- DAY（日期）：N(2) · 主键3 · 辅助 —— 同8.1节中“日期”字段\n- MYDAVW（多年日平均蓄水量）：N(9,3) · 单位 106m3 · 辅助 —— 指定水库系列中月份和日期字段所表日期的每日8时蓄水量的算术平均值，计量单位为106m3。\n- BGYR（开始年份）：N(4) · 辅助 —— 同5.12节中“开始年份”字段。\n- EDYR（结束年份）：N(4) · 辅助 —— 同5.12节中“结束年份”字段。\n- STTYRNUM（统计年数）：N(4) · 辅助 —— 同8.1节中“统计年数”字段。\n- COMMENTS（备注）：VC(200) · 系统 —— 同5.1节中“备注”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_004_0009"]	2026-12-24T03:26:25.011Z	rainwater-db-import	\N	\N	\N	\N
item_5a2bdf3fbee447999329402411e8cbc7	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_INSTCD_E 交换单位信息表（交换信息类 (Exchange Information)）	表：ST_INSTCD_E（交换单位信息表）\n类别：交换信息类 (Exchange Information)（表编号 ST_005_0001）\n主键：INSTCD(1)\n关键字段：INSTCD\n字段（10）：\n- INSTCD（单位代码）：C(10) · 主键1 · 关键 —— 同5.15节中“单位代码”字段。\n- INSTNM（单位名称）：C(40) · 辅助 —— 同5.15节中“单位名称”字段。\n- EXCTYPE（交换类型）：C(1) · 辅助 —— 信息交换单位的类型，代码及其含义应按表117确定。\n- EXCIP（IP地址）：VC(39) · 辅助 —— 信息交换系统运行服务器的IP地址。\n- EXCPORT（端口号）：N(5) · 辅助 —— 信息交换系统WEB服务对应的端口号。范围80～10000，默认值为80。\n- EXCSRV（服务名）：C(32) · 辅助 —— 信息交换系统的WEB服务名称。默认：HYITS。\n- WEBURL（手工上传网址）：C(50) · 辅助 —— 用于手工上传信息的对方网络地址，采用因特网上网页的地址格式或者IP地址格式填写。\n- PASSWORD（手工上传密码）：C(32) · 辅助 —— 传输信息所需的身份认证密码，长度为32位以内的字符串。\n- ISSTARTS（启动交换）：C(1) · 辅助 —— 定义信息交换是否启动，0：不启动交换，1：启动交换，默认值：0。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_005_0001"]	2026-12-24T03:26:25.018Z	rainwater-db-import	\N	\N	\N	\N
item_db58ed7ce99949178bb6df40a1c078c2	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_STCD_E 交换站点信息表（交换信息类 (Exchange Information)）	表：ST_STCD_E（交换站点信息表）\n类别：交换信息类 (Exchange Information)（表编号 ST_005_0002）\n主键：INSTCD(1)，STCD(2)\n关键字段：INSTCD、STCD\n字段（3）：\n- INSTCD（单位代码）：C(10) · 主键1 · 关键 —— 同5.15节中“单位代码”字段。\n- STCD（测站编码）：C(8) · 主键2 · 关键 —— 同5.1节中“测站编码”字段，本表指交换信息的测站编码。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_005_0002"]	2026-12-24T03:26:25.026Z	rainwater-db-import	\N	\N	\N	\N
item_4691c76d6a4944d5a11405c77acd47a7	prj_1a36171822df45cd845e51349a3802e1	data_contract	ST_TABLE_E 交换表单信息表（交换信息类 (Exchange Information)）	表：ST_TABLE_E（交换表单信息表）\n类别：交换信息类 (Exchange Information)（表编号 ST_005_0003）\n主键：INSTCD(1)，TABID(2)\n关键字段：INSTCD、TABID\n字段（4）：\n- INSTCD（单位代码）：C(10) · 主键1 · 关键 —— 同5.15节中”单位代码”字段。\n- TABID（表标识）：C (20) · 主键2 · 关键 —— 交换信息表单的英文标识符。\n- ISSTARTS（启动交换）：C(1) · 辅助 —— 同9.1节中“启动交换”字段。\n- MODITIME（时间戳）：DATETIME · 系统 —— 同5.1节中“时间戳”字段。	industry	雨水情库	table	proposed	\N	\N	[]	["SL323-2011 ST_005_0003"]	2026-12-24T03:26:25.035Z	rainwater-db-import	\N	\N	\N	\N
item_07df5bf8009646fc8897828bb2b577d9	prj_1a36171822df45cd845e51349a3802e1	business_rule	雨水情库常用表：ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R / ST_RSVR_R 四张覆盖约 95% 日常场景	日常查雨水情，先查这四张（覆盖约 95% 的实时雨水情库使用场景）：\n\n| 表 | 用途 | 关键字段 |\n|---|---|---|\n| ST_STBPRP_B | 测站基本属性（站名/河流/流域/位置/站类），所有表的关联入口 | STCD、STNM、RVNM、HNNM、BSNM、STTP、LGTD、LTTD |\n| ST_PPTN_R | 实时降水量 | TM、STCD、DRP（时段）、DYP（日）、INTV（时段长） |\n| ST_RIVER_R | 河道水情（水位 + 流量） | TM、STCD、Z（水位）、Q（流量） |\n| ST_RSVR_R | 水库水情（库水位 + 出入库 + 蓄水量） | TM、STCD、RZ、INQ、OQ、W |\n\n其余按需再取：\n- 防洪指标/汛限：ST_RVFCCH_B（河道站）、ST_RSVRFCCH_B（水库站）、ST_RSVRFSR_B（汛限水位）\n- 关系曲线：ST_ZQRL_B（水位流量关系）、ST_ZVARL_B（库容曲线）\n- 预报：ST_FORECAST_F + ST_FORECASTC_F\n- 传播时间：ST_FSDR_B\n- 闸泵潮：ST_WAS_R、ST_GATE_R、ST_PUMP_R、ST_TIDE_R\n\n读法：先按 STTP 站类确定该站属于哪张实时表，再用 STCD + TM 取数；不要一上来就 JOIN 全库。\n\n来源：CORE4 核心表精装修（SL323-2011）	team	雨水情库	experience	proposed	\N	\N	[]	["SL323-2011 CORE4 核心表精装修"]	2026-12-24T03:26:25.043Z	rainwater-db-import	\N	\N	\N	\N
item_6d0dc72d261a4431addbeb87dc73f5ea	prj_1a36171822df45cd845e51349a3802e1	business_rule	雨水情库常用表：ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R / ST_RSVR_R 四张覆盖约 95% 日常场景	日常查雨水情，先查这四张（覆盖约 95% 的实时雨水情库使用场景）：\n\n| 表 | 用途 | 关键字段 |\n|---|---|---|\n| ST_STBPRP_B | 测站基本属性（站名/河流/流域/位置/站类），所有表的关联入口 | STCD、STNM、RVNM、HNNM、BSNM、STTP、LGTD、LTTD |\n| ST_PPTN_R | 实时降水量 | TM、STCD、DRP（时段）、DYP（日）、INTV（时段长） |\n| ST_RIVER_R | 河道水情（水位 + 流量） | TM、STCD、Z（水位）、Q（流量） |\n| ST_RSVR_R | 水库水情（库水位 + 出入库 + 蓄水量） | TM、STCD、RZ、INQ、OQ、W |\n\n其余按需再取：\n- 防洪指标/汛限：ST_RVFCCH_B（河道站）、ST_RSVRFCCH_B（水库站）、ST_RSVRFSR_B（汛限水位）\n- 关系曲线：ST_ZQRL_B（水位流量关系）、ST_ZVARL_B（库容曲线）\n- 预报：ST_FORECAST_F + ST_FORECASTC_F\n- 传播时间：ST_FSDR_B\n- 闸泵潮：ST_WAS_R、ST_GATE_R、ST_PUMP_R、ST_TIDE_R\n\n读法：先按 STTP 站类确定该站属于哪张实时表，再用 STCD + TM 取数；不要一上来就 JOIN 全库。\n\n来源：CORE4 核心表精装修（SL323-2011）	team	雨水情库	experience	retired	\N	\N	[]	["SL323-2011 CORE4 核心表精装修"]	2026-12-24T03:27:44.550Z	rainwater-db-import	\N	\N	\N	\N
item_13fe1843155943ad99541d7c8b85c2f7	prj_1a36171822df45cd845e51349a3802e1	business_rule	雨水情库常用表：ST_STBPRP_B / ST_PPTN_R / ST_RIVER_R / ST_RSVR_R 四张覆盖约 95% 日常场景	日常查雨水情，先查这四张（覆盖约 95% 的实时雨水情库使用场景）：\n\n| 表 | 用途 | 关键字段 |\n|---|---|---|\n| ST_STBPRP_B | 测站基本属性（站名/河流/流域/位置/站类），所有表的关联入口 | STCD、STNM、RVNM、HNNM、BSNM、STTP、LGTD、LTTD |\n| ST_PPTN_R | 实时降水量 | TM、STCD、DRP（时段）、DYP（日）、INTV（时段长） |\n| ST_RIVER_R | 河道水情（水位 + 流量） | TM、STCD、Z（水位）、Q（流量） |\n| ST_RSVR_R | 水库水情（库水位 + 出入库 + 蓄水量） | TM、STCD、RZ、INQ、OQ、W |\n\n其余按需再取：\n- 防洪指标/汛限：ST_RVFCCH_B（河道站）、ST_RSVRFCCH_B（水库站）、ST_RSVRFSR_B（汛限水位）\n- 关系曲线：ST_ZQRL_B（水位流量关系）、ST_ZVARL_B（库容曲线）\n- 预报：ST_FORECAST_F + ST_FORECASTC_F\n- 传播时间：ST_FSDR_B\n- 闸泵潮：ST_WAS_R、ST_GATE_R、ST_PUMP_R、ST_TIDE_R\n\n读法：先按 STTP 站类确定该站属于哪张实时表，再用 STCD + TM 取数；不要一上来就 JOIN 全库。\n\n来源：CORE4 核心表精装修（SL323-2011）	team	雨水情库	experience	retired	\N	\N	[]	["SL323-2011 CORE4 核心表精装修"]	2026-12-24T03:28:14.208Z	rainwater-db-import	\N	\N	\N	\N
\.


--
-- Data for Name: workflow_templates; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.workflow_templates (template_id, name, description, status, version, project_id, kind, nodes, created_by, created_at, activated_at, supersedes, built_in) FROM stdin;
wft_53dc978543664c1c856528fc379b9d62	contract-first-api	先确认接口契约，再由前端和后端并行实现，最后联调测试。	active	1	prj_cbc7f98fa1aa4512940854c7c8056e9a	api-development	[{"key":"contract","title":"接口契约设计","purpose_template":"定义接口路径、方法、请求/响应与错误约定。","done_when_template":["接口契约经确认并形成可引用版本"],"role_hint":"api-designer","depends_on":[],"outputs":["api_contract","api_document","mock_definition"]},{"key":"frontend","title":"前端按契约实现","purpose_template":"前端严格按已确认接口契约实现交互与数据映射。","done_when_template":["前端功能完成且 mock 场景通过"],"role_hint":"frontend","depends_on":["contract"],"outputs":["frontend_change"]},{"key":"backend","title":"后端按契约实现","purpose_template":"后端严格按已确认接口契约实现接口与校验。","done_when_template":["后端接口完成且契约测试通过"],"role_hint":"backend","depends_on":["contract"],"outputs":["backend_change"]},{"key":"integration","title":"前后端联调测试","purpose_template":"在真实前后端组合上验证契约、异常与边界场景。","done_when_template":["前后端联调通过，契约偏差已处置"],"role_hint":"tester","depends_on":["frontend","backend"],"outputs":["integration_report"]}]	演示	2026-11-19T09:09:46.998Z	2026-11-19T09:09:47.023Z	\N	t
\.


--
-- Name: actor_capabilities actor_capabilities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actor_capabilities
    ADD CONSTRAINT actor_capabilities_pkey PRIMARY KEY (actor_id, capability_key);


--
-- Name: actor_credentials actor_credentials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actor_credentials
    ADD CONSTRAINT actor_credentials_pkey PRIMARY KEY (credential_id);


--
-- Name: actor_credentials actor_credentials_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actor_credentials
    ADD CONSTRAINT actor_credentials_token_hash_key UNIQUE (token_hash);


--
-- Name: actor_ips actor_ips_actor_id_ip_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actor_ips
    ADD CONSTRAINT actor_ips_actor_id_ip_key UNIQUE (actor_id, ip);


--
-- Name: actor_ips actor_ips_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actor_ips
    ADD CONSTRAINT actor_ips_pkey PRIMARY KEY (ip_id);


--
-- Name: actors actors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actors
    ADD CONSTRAINT actors_pkey PRIMARY KEY (actor_id);


--
-- Name: ai_suggestions ai_suggestions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_suggestions
    ADD CONSTRAINT ai_suggestions_pkey PRIMARY KEY (suggestion_id);


--
-- Name: artifacts artifacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.artifacts
    ADD CONSTRAINT artifacts_pkey PRIMARY KEY (artifact_id);


--
-- Name: assessments assessments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_pkey PRIMARY KEY (assessment_id);


--
-- Name: claims claims_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.claims
    ADD CONSTRAINT claims_pkey PRIMARY KEY (claim_id);


--
-- Name: command_ledger command_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.command_ledger
    ADD CONSTRAINT command_ledger_pkey PRIMARY KEY (command_id);


--
-- Name: convention_packs convention_packs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.convention_packs
    ADD CONSTRAINT convention_packs_pkey PRIMARY KEY (pack_id);


--
-- Name: decisions decisions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decisions
    ADD CONSTRAINT decisions_pkey PRIMARY KEY (decision_id);


--
-- Name: definition_events definition_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.definition_events
    ADD CONSTRAINT definition_events_pkey PRIMARY KEY (event_id);


--
-- Name: delegations delegations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delegations
    ADD CONSTRAINT delegations_pkey PRIMARY KEY (delegation_id);


--
-- Name: diagrams diagrams_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.diagrams
    ADD CONSTRAINT diagrams_pkey PRIMARY KEY (diagram_id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (event_id);


--
-- Name: external_facts external_facts_dedupe_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.external_facts
    ADD CONSTRAINT external_facts_dedupe_key_key UNIQUE (dedupe_key);


--
-- Name: external_facts external_facts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.external_facts
    ADD CONSTRAINT external_facts_pkey PRIMARY KEY (fact_id);


--
-- Name: feedback_items feedback_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.feedback_items
    ADD CONSTRAINT feedback_items_pkey PRIMARY KEY (feedback_id);


--
-- Name: impact_items impact_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.impact_items
    ADD CONSTRAINT impact_items_pkey PRIMARY KEY (impact_item_id);


--
-- Name: incidents incidents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidents
    ADD CONSTRAINT incidents_pkey PRIMARY KEY (incident_id);


--
-- Name: judgment_points judgment_points_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.judgment_points
    ADD CONSTRAINT judgment_points_pkey PRIMARY KEY (judgment_id);


--
-- Name: llm_model_grants llm_model_grants_model_id_actor_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_model_grants
    ADD CONSTRAINT llm_model_grants_model_id_actor_id_key UNIQUE (model_id, actor_id);


--
-- Name: llm_model_grants llm_model_grants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_model_grants
    ADD CONSTRAINT llm_model_grants_pkey PRIMARY KEY (grant_id);


--
-- Name: llm_models llm_models_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_models
    ADD CONSTRAINT llm_models_pkey PRIMARY KEY (model_id);


--
-- Name: llm_usage_logs llm_usage_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_usage_logs
    ADD CONSTRAINT llm_usage_logs_pkey PRIMARY KEY (log_id);


--
-- Name: material_extractions material_extractions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.material_extractions
    ADD CONSTRAINT material_extractions_pkey PRIMARY KEY (extraction_id);


--
-- Name: materials materials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.materials
    ADD CONSTRAINT materials_pkey PRIMARY KEY (material_id);


--
-- Name: notification_prefs notification_prefs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_prefs
    ADD CONSTRAINT notification_prefs_pkey PRIMARY KEY (actor_id, kind);


--
-- Name: notifications notifications_dedupe_key_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_dedupe_key_key UNIQUE (dedupe_key);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (notification_id);


--
-- Name: outbox outbox_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outbox
    ADD CONSTRAINT outbox_pkey PRIMARY KEY (event_id);


--
-- Name: outbox_subscriptions outbox_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.outbox_subscriptions
    ADD CONSTRAINT outbox_subscriptions_pkey PRIMARY KEY (subscription_id);


--
-- Name: project_data_endpoints project_data_endpoints_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_data_endpoints
    ADD CONSTRAINT project_data_endpoints_pkey PRIMARY KEY (endpoint_id);


--
-- Name: project_data_sources project_data_sources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_data_sources
    ADD CONSTRAINT project_data_sources_pkey PRIMARY KEY (source_id);


--
-- Name: project_initiations project_initiations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_initiations
    ADD CONSTRAINT project_initiations_pkey PRIMARY KEY (initiation_id);


--
-- Name: project_members project_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_members
    ADD CONSTRAINT project_members_pkey PRIMARY KEY (project_id, actor_id);


--
-- Name: project_memory_policy project_memory_policy_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_memory_policy
    ADD CONSTRAINT project_memory_policy_pkey PRIMARY KEY (project_id, layer_id);


--
-- Name: project_repositories project_repositories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_repositories
    ADD CONSTRAINT project_repositories_pkey PRIMARY KEY (repository_id);


--
-- Name: project_role_capacities project_role_capacities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_role_capacities
    ADD CONSTRAINT project_role_capacities_pkey PRIMARY KEY (project_id, role);


--
-- Name: projects projects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.projects
    ADD CONSTRAINT projects_pkey PRIMARY KEY (project_id);


--
-- Name: question_comments question_comments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_comments
    ADD CONSTRAINT question_comments_pkey PRIMARY KEY (comment_id);


--
-- Name: questions questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.questions
    ADD CONSTRAINT questions_pkey PRIMARY KEY (question_id);


--
-- Name: releases releases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.releases
    ADD CONSTRAINT releases_pkey PRIMARY KEY (release_id);


--
-- Name: requirements requirements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.requirements
    ADD CONSTRAINT requirements_pkey PRIMARY KEY (requirement_id);


--
-- Name: reviews reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_pkey PRIMARY KEY (review_id);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (setting_key);


--
-- Name: submission_comments submission_comments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.submission_comments
    ADD CONSTRAINT submission_comments_pkey PRIMARY KEY (comment_id);


--
-- Name: submissions submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_pkey PRIMARY KEY (submission_id);


--
-- Name: task_fact_links task_fact_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_fact_links
    ADD CONSTRAINT task_fact_links_pkey PRIMARY KEY (task_id, fact_id);


--
-- Name: tasks tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (task_id);


--
-- Name: trunk_changes trunk_changes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trunk_changes
    ADD CONSTRAINT trunk_changes_pkey PRIMARY KEY (change_id);


--
-- Name: trunk_items trunk_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trunk_items
    ADD CONSTRAINT trunk_items_pkey PRIMARY KEY (item_id);


--
-- Name: workflow_templates workflow_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_templates
    ADD CONSTRAINT workflow_templates_pkey PRIMARY KEY (template_id);


--
-- Name: idx_actor_ips_actor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_actor_ips_actor ON public.actor_ips USING btree (actor_id);


--
-- Name: idx_actors_type_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_actors_type_status ON public.actors USING btree (type, status);


--
-- Name: idx_ai_suggestions_change; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_suggestions_change ON public.ai_suggestions USING btree (change_id);


--
-- Name: idx_ai_suggestions_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_suggestions_project ON public.ai_suggestions USING btree (project_id);


--
-- Name: idx_ai_suggestions_requirement; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ai_suggestions_requirement ON public.ai_suggestions USING btree (requirement_id);


--
-- Name: idx_artifacts_project_name_version; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_artifacts_project_name_version ON public.artifacts USING btree (project_id, name, version);


--
-- Name: idx_artifacts_project_type_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_artifacts_project_type_status ON public.artifacts USING btree (project_id, type, status);


--
-- Name: idx_assessments_requirement; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assessments_requirement ON public.assessments USING btree (requirement_id);


--
-- Name: idx_capabilities_key; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_capabilities_key ON public.actor_capabilities USING btree (capability_key);


--
-- Name: idx_claims_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_claims_status ON public.claims USING btree (status);


--
-- Name: idx_claims_task; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_claims_task ON public.claims USING btree (task_id);


--
-- Name: idx_command_ledger_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_command_ledger_created ON public.command_ledger USING btree (created_at);


--
-- Name: idx_convention_packs_project_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_convention_packs_project_status ON public.convention_packs USING btree (project_id, status);


--
-- Name: idx_convention_packs_scope_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_convention_packs_scope_status ON public.convention_packs USING btree (scope, status);


--
-- Name: idx_credentials_actor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_credentials_actor ON public.actor_credentials USING btree (actor_id);


--
-- Name: idx_decisions_requirement; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_decisions_requirement ON public.decisions USING btree (requirement_id);


--
-- Name: idx_definition_events_object; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_definition_events_object ON public.definition_events USING btree (object_type, object_id, occurred_at);


--
-- Name: idx_definition_events_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_definition_events_project ON public.definition_events USING btree (project_id, occurred_at);


--
-- Name: idx_delegations_agent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delegations_agent ON public.delegations USING btree (agent_actor_id);


--
-- Name: idx_delegations_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_delegations_project ON public.delegations USING btree (project_id);


--
-- Name: idx_diagrams_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_diagrams_parent ON public.diagrams USING btree (parent_diagram_id);


--
-- Name: idx_diagrams_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_diagrams_project ON public.diagrams USING btree (project_id, kind);


--
-- Name: idx_events_object; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_events_object ON public.events USING btree (object_type, object_id);


--
-- Name: idx_events_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_events_project ON public.events USING btree (project_id);


--
-- Name: idx_events_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_events_type ON public.events USING btree (event_type);


--
-- Name: idx_external_facts_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_external_facts_kind ON public.external_facts USING btree (kind);


--
-- Name: idx_external_facts_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_external_facts_project ON public.external_facts USING btree (project_id, source);


--
-- Name: idx_external_facts_repo; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_external_facts_repo ON public.external_facts USING btree (repository_id, received_at);


--
-- Name: idx_extractions_kind_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_extractions_kind_status ON public.material_extractions USING btree (kind, status);


--
-- Name: idx_extractions_material; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_extractions_material ON public.material_extractions USING btree (material_id);


--
-- Name: idx_feedback_items_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_feedback_items_created ON public.feedback_items USING btree (created_at);


--
-- Name: idx_feedback_items_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_feedback_items_kind ON public.feedback_items USING btree (kind);


--
-- Name: idx_feedback_items_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_feedback_items_project ON public.feedback_items USING btree (project_id);


--
-- Name: idx_feedback_items_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_feedback_items_status ON public.feedback_items USING btree (status);


--
-- Name: idx_impact_items_assessment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_impact_items_assessment ON public.impact_items USING btree (assessment_status);


--
-- Name: idx_impact_items_change; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_impact_items_change ON public.impact_items USING btree (change_id);


--
-- Name: idx_impact_items_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_impact_items_source ON public.impact_items USING btree (source_type, source_id);


--
-- Name: idx_incidents_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_incidents_project ON public.incidents USING btree (project_id);


--
-- Name: idx_incidents_severity; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_incidents_severity ON public.incidents USING btree (severity);


--
-- Name: idx_incidents_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_incidents_status ON public.incidents USING btree (status);


--
-- Name: idx_initiations_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_initiations_project ON public.project_initiations USING btree (project_id);


--
-- Name: idx_judgment_points_requirement; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_judgment_points_requirement ON public.judgment_points USING btree (requirement_id, order_index);


--
-- Name: idx_llm_grants_actor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_grants_actor ON public.llm_model_grants USING btree (actor_id);


--
-- Name: idx_llm_models_default; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_models_default ON public.llm_models USING btree (is_default);


--
-- Name: idx_llm_usage_actor; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_usage_actor ON public.llm_usage_logs USING btree (actor_id, created_at);


--
-- Name: idx_llm_usage_ip; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_llm_usage_ip ON public.llm_usage_logs USING btree (ip, created_at);


--
-- Name: idx_materials_kind; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_materials_kind ON public.materials USING btree (kind);


--
-- Name: idx_materials_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_materials_project ON public.materials USING btree (project_id);


--
-- Name: idx_members_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_members_project ON public.project_members USING btree (project_id);


--
-- Name: idx_notifications_actor_read; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_actor_read ON public.notifications USING btree (actor_id, read_at);


--
-- Name: idx_notifications_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_created ON public.notifications USING btree (created_at);


--
-- Name: idx_outbox_available; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outbox_available ON public.outbox USING btree (available_at);


--
-- Name: idx_outbox_delivered; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_outbox_delivered ON public.outbox USING btree (delivered_at);


--
-- Name: idx_project_data_endpoints_source; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_data_endpoints_source ON public.project_data_endpoints USING btree (source_id, enabled);


--
-- Name: idx_project_data_sources_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_data_sources_project ON public.project_data_sources USING btree (project_id, enabled);


--
-- Name: idx_project_repositories_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_project_repositories_project ON public.project_repositories USING btree (project_id, status);


--
-- Name: idx_projects_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_projects_status ON public.projects USING btree (status);


--
-- Name: idx_question_comments_question; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_question_comments_question ON public.question_comments USING btree (question_id, created_at);


--
-- Name: idx_questions_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_questions_project ON public.questions USING btree (project_id, status);


--
-- Name: idx_releases_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_releases_project ON public.releases USING btree (project_id);


--
-- Name: idx_requirements_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_requirements_project ON public.requirements USING btree (project_id);


--
-- Name: idx_requirements_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_requirements_status ON public.requirements USING btree (status);


--
-- Name: idx_reviews_submission; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_reviews_submission ON public.reviews USING btree (submission_id);


--
-- Name: idx_submission_comments_submission; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_submission_comments_submission ON public.submission_comments USING btree (submission_id, created_at);


--
-- Name: idx_submissions_claim; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_submissions_claim ON public.submissions USING btree (claim_id);


--
-- Name: idx_submissions_task; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_submissions_task ON public.submissions USING btree (task_id);


--
-- Name: idx_task_fact_links_fact; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_fact_links_fact ON public.task_fact_links USING btree (fact_id);


--
-- Name: idx_tasks_assignee; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_assignee ON public.tasks USING btree (assignee_id);


--
-- Name: idx_tasks_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_project ON public.tasks USING btree (project_id);


--
-- Name: idx_tasks_requirement; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_requirement ON public.tasks USING btree (requirement_id);


--
-- Name: idx_tasks_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_tasks_status ON public.tasks USING btree (status);


--
-- Name: idx_trunk_changes_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trunk_changes_project ON public.trunk_changes USING btree (project_id);


--
-- Name: idx_trunk_changes_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trunk_changes_status ON public.trunk_changes USING btree (status);


--
-- Name: idx_trunk_items_project; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trunk_items_project ON public.trunk_items USING btree (project_id);


--
-- Name: idx_trunk_items_project_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trunk_items_project_status ON public.trunk_items USING btree (project_id, status);


--
-- Name: idx_trunk_items_scope; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trunk_items_scope ON public.trunk_items USING btree (project_id, scope, topic);


--
-- Name: idx_trunk_items_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_trunk_items_status ON public.trunk_items USING btree (status);


--
-- Name: idx_workflow_templates_kind_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_workflow_templates_kind_status ON public.workflow_templates USING btree (kind, status);


--
-- Name: idx_workflow_templates_project_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_workflow_templates_project_status ON public.workflow_templates USING btree (project_id, status);


--
-- Name: uq_actors_username; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_actors_username ON public.actors USING btree (username) WHERE (username IS NOT NULL);


--
-- Name: uq_claims_active_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_claims_active_owner ON public.claims USING btree (task_id) WHERE ((status = 'active'::text) AND (role = 'owner'::text));


--
-- Name: uq_project_data_endpoints_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_project_data_endpoints_name ON public.project_data_endpoints USING btree (project_id, name);


--
-- Name: uq_project_data_sources_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_project_data_sources_name ON public.project_data_sources USING btree (project_id, name);


--
-- Name: uq_project_repositories_url; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_project_repositories_url ON public.project_repositories USING btree (project_id, url);


--
-- Name: uq_releases_project_version; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_releases_project_version ON public.releases USING btree (project_id, version);


--
-- Name: actor_capabilities actor_capabilities_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actor_capabilities
    ADD CONSTRAINT actor_capabilities_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.actors(actor_id);


--
-- Name: actor_credentials actor_credentials_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actor_credentials
    ADD CONSTRAINT actor_credentials_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.actors(actor_id);


--
-- Name: actor_ips actor_ips_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.actor_ips
    ADD CONSTRAINT actor_ips_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.actors(actor_id);


--
-- Name: artifacts artifacts_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.artifacts
    ADD CONSTRAINT artifacts_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: artifacts artifacts_source_submission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.artifacts
    ADD CONSTRAINT artifacts_source_submission_id_fkey FOREIGN KEY (source_submission_id) REFERENCES public.submissions(submission_id);


--
-- Name: artifacts artifacts_source_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.artifacts
    ADD CONSTRAINT artifacts_source_task_id_fkey FOREIGN KEY (source_task_id) REFERENCES public.tasks(task_id);


--
-- Name: artifacts artifacts_supersedes_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.artifacts
    ADD CONSTRAINT artifacts_supersedes_fkey FOREIGN KEY (supersedes) REFERENCES public.artifacts(artifact_id);


--
-- Name: assessments assessments_requirement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assessments
    ADD CONSTRAINT assessments_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES public.requirements(requirement_id);


--
-- Name: claims claims_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.claims
    ADD CONSTRAINT claims_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(task_id);


--
-- Name: convention_packs convention_packs_imported_from_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.convention_packs
    ADD CONSTRAINT convention_packs_imported_from_fkey FOREIGN KEY (imported_from) REFERENCES public.convention_packs(pack_id);


--
-- Name: convention_packs convention_packs_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.convention_packs
    ADD CONSTRAINT convention_packs_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: convention_packs convention_packs_supersedes_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.convention_packs
    ADD CONSTRAINT convention_packs_supersedes_fkey FOREIGN KEY (supersedes) REFERENCES public.convention_packs(pack_id);


--
-- Name: decisions decisions_requirement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decisions
    ADD CONSTRAINT decisions_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES public.requirements(requirement_id);


--
-- Name: definition_events definition_events_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.definition_events
    ADD CONSTRAINT definition_events_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: delegations delegations_agent_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delegations
    ADD CONSTRAINT delegations_agent_actor_id_fkey FOREIGN KEY (agent_actor_id) REFERENCES public.actors(actor_id);


--
-- Name: delegations delegations_on_behalf_of_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delegations
    ADD CONSTRAINT delegations_on_behalf_of_fkey FOREIGN KEY (on_behalf_of) REFERENCES public.actors(actor_id);


--
-- Name: delegations delegations_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.delegations
    ADD CONSTRAINT delegations_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: diagrams diagrams_parent_diagram_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.diagrams
    ADD CONSTRAINT diagrams_parent_diagram_id_fkey FOREIGN KEY (parent_diagram_id) REFERENCES public.diagrams(diagram_id);


--
-- Name: diagrams diagrams_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.diagrams
    ADD CONSTRAINT diagrams_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: events events_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: external_facts external_facts_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.external_facts
    ADD CONSTRAINT external_facts_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: external_facts external_facts_repository_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.external_facts
    ADD CONSTRAINT external_facts_repository_id_fkey FOREIGN KEY (repository_id) REFERENCES public.project_repositories(repository_id);


--
-- Name: impact_items impact_items_change_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.impact_items
    ADD CONSTRAINT impact_items_change_id_fkey FOREIGN KEY (change_id) REFERENCES public.trunk_changes(change_id);


--
-- Name: incidents incidents_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidents
    ADD CONSTRAINT incidents_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: judgment_points judgment_points_requirement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.judgment_points
    ADD CONSTRAINT judgment_points_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES public.requirements(requirement_id);


--
-- Name: llm_model_grants llm_model_grants_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_model_grants
    ADD CONSTRAINT llm_model_grants_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.actors(actor_id);


--
-- Name: llm_model_grants llm_model_grants_model_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.llm_model_grants
    ADD CONSTRAINT llm_model_grants_model_id_fkey FOREIGN KEY (model_id) REFERENCES public.llm_models(model_id);


--
-- Name: material_extractions material_extractions_material_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.material_extractions
    ADD CONSTRAINT material_extractions_material_id_fkey FOREIGN KEY (material_id) REFERENCES public.materials(material_id);


--
-- Name: materials materials_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.materials
    ADD CONSTRAINT materials_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: notification_prefs notification_prefs_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_prefs
    ADD CONSTRAINT notification_prefs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.actors(actor_id);


--
-- Name: notifications notifications_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.actors(actor_id);


--
-- Name: notifications notifications_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: project_data_endpoints project_data_endpoints_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_data_endpoints
    ADD CONSTRAINT project_data_endpoints_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: project_data_endpoints project_data_endpoints_source_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_data_endpoints
    ADD CONSTRAINT project_data_endpoints_source_id_fkey FOREIGN KEY (source_id) REFERENCES public.project_data_sources(source_id);


--
-- Name: project_data_sources project_data_sources_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_data_sources
    ADD CONSTRAINT project_data_sources_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: project_initiations project_initiations_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_initiations
    ADD CONSTRAINT project_initiations_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: project_members project_members_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_members
    ADD CONSTRAINT project_members_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.actors(actor_id);


--
-- Name: project_members project_members_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_members
    ADD CONSTRAINT project_members_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: project_memory_policy project_memory_policy_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_memory_policy
    ADD CONSTRAINT project_memory_policy_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: project_repositories project_repositories_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_repositories
    ADD CONSTRAINT project_repositories_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: project_role_capacities project_role_capacities_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.project_role_capacities
    ADD CONSTRAINT project_role_capacities_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: question_comments question_comments_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.question_comments
    ADD CONSTRAINT question_comments_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(question_id);


--
-- Name: questions questions_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.questions
    ADD CONSTRAINT questions_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: releases releases_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.releases
    ADD CONSTRAINT releases_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: requirements requirements_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.requirements
    ADD CONSTRAINT requirements_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: reviews reviews_submission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reviews
    ADD CONSTRAINT reviews_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES public.submissions(submission_id);


--
-- Name: submission_comments submission_comments_submission_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.submission_comments
    ADD CONSTRAINT submission_comments_submission_id_fkey FOREIGN KEY (submission_id) REFERENCES public.submissions(submission_id);


--
-- Name: submissions submissions_claim_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_claim_id_fkey FOREIGN KEY (claim_id) REFERENCES public.claims(claim_id);


--
-- Name: submissions submissions_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.submissions
    ADD CONSTRAINT submissions_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(task_id);


--
-- Name: task_fact_links task_fact_links_fact_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_fact_links
    ADD CONSTRAINT task_fact_links_fact_id_fkey FOREIGN KEY (fact_id) REFERENCES public.external_facts(fact_id);


--
-- Name: task_fact_links task_fact_links_task_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.task_fact_links
    ADD CONSTRAINT task_fact_links_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(task_id);


--
-- Name: tasks tasks_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: tasks tasks_requirement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_requirement_id_fkey FOREIGN KEY (requirement_id) REFERENCES public.requirements(requirement_id);


--
-- Name: trunk_changes trunk_changes_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trunk_changes
    ADD CONSTRAINT trunk_changes_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: trunk_changes trunk_changes_trigger_requirement_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trunk_changes
    ADD CONSTRAINT trunk_changes_trigger_requirement_id_fkey FOREIGN KEY (trigger_requirement_id) REFERENCES public.requirements(requirement_id);


--
-- Name: trunk_items trunk_items_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.trunk_items
    ADD CONSTRAINT trunk_items_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: workflow_templates workflow_templates_project_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_templates
    ADD CONSTRAINT workflow_templates_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(project_id);


--
-- Name: workflow_templates workflow_templates_supersedes_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workflow_templates
    ADD CONSTRAINT workflow_templates_supersedes_fkey FOREIGN KEY (supersedes) REFERENCES public.workflow_templates(template_id);


--
-- PostgreSQL database dump complete
--

\unrestrict 3Ln0JRfFznpqpnNPkH3M8JRwOqzm73SW1NiM94YZomamUj0OYn2jeHYzphuzWEa

