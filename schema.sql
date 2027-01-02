-- J18 賽馬歷史賽果分析與 AI 輔助資料庫 Schema
-- 專為 Railway (PostgreSQL) 部署設計

-- ==========================================
-- 1. 賽日層 (Meetings)
-- ==========================================
CREATE TABLE race_meetings (
    meeting_id VARCHAR(50) PRIMARY KEY, -- 例如 '2026-07-15'
    racing_date DATE NOT NULL UNIQUE,
    file_name VARCHAR(100),
    file_mtime BIGINT,
    file_size BIGINT,
    race_count INT,
    raw_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==========================================
-- 2. 賽事層 (Races)
-- ==========================================
CREATE TABLE races (
    race_id VARCHAR(50) PRIMARY KEY, -- 例如 '20260715HV01' (日期 + 場地 + 場次)
    meeting_id VARCHAR(50) REFERENCES race_meetings(meeting_id) ON DELETE CASCADE,
    race_num INT NOT NULL,
    title VARCHAR(50),
    race_name VARCHAR(100),
    class VARCHAR(50),
    distance_m INT,             -- 例如 1650
    distance_text VARCHAR(50),  -- 例如 '1650米'
    rating_text VARCHAR(50),    -- 例如 '40-0'
    course VARCHAR(100),        -- 草地等；jjjc 原文可能較長，sync 端會 clip 至欄寬
    track VARCHAR(50),          -- 例如 '"C" 賽道'
    ground VARCHAR(100),        -- 好地等；超長 going 由 jjjc_results_sync._clip 保護
    race_time_raw VARCHAR(50),
    raw_detail_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(meeting_id, race_num)
);

-- 2.1 賽事分段時間 (Race Sectionals)
CREATE TABLE race_sectionals (
    id SERIAL PRIMARY KEY,
    race_id VARCHAR(50) REFERENCES races(race_id) ON DELETE CASCADE,
    stage_no INT NOT NULL,
    sectional_time VARCHAR(20),
    split_1 VARCHAR(20),
    split_2 VARCHAR(20),
    raw_json JSONB,
    UNIQUE(race_id, stage_no)
);

-- ==========================================
-- 3. 馬匹成績層 (Runners) - 最核心的統計表
-- ==========================================
CREATE TABLE runners (
    runner_id VARCHAR(50) PRIMARY KEY, -- 直接使用 API 回傳的 id, 例如 '20260715HV01J080'
    race_id VARCHAR(50) REFERENCES races(race_id) ON DELETE CASCADE,
    horse_id VARCHAR(50) NOT NULL,     -- 例如 'HK_2023_J080'
    racing_horse_id BIGINT,
    horse_no INT,
    brand_num VARCHAR(20),
    horse_name VARCHAR(100),
    finish_order_raw VARCHAR(20),      -- 保留 'DNF', 'WX-A' 等文字
    finish_order_num INT,              -- 清洗後的數字名次
    final_time VARCHAR(20),
    jockey_name VARCHAR(50),
    trainer_name VARCHAR(50),
    handicap_weight NUMERIC,
    bar_draw INT,
    runner_rating INT,
    runner_rating_delta INT,
    horse_body_weight NUMERIC,         -- 例如 1095
    horse_body_weight_delta NUMERIC,   -- 例如 +14
    optimal_time VARCHAR(20),
    age INT,
    sex VARCHAR(20),
    gear_raw VARCHAR(50),              -- 例如 'V-/B2/TT'
    last_six_run_raw VARCHAR(50),
    bonus NUMERIC,                     -- 千分位清洗後數字
    priority VARCHAR(10),
    trump_card VARCHAR(10),
    preference VARCHAR(10),
    scratched BOOLEAN DEFAULT FALSE,
    win_probability_raw VARCHAR(20),
    pla_probability_raw VARCHAR(20),
    raw_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(race_id, horse_no)
);

-- 3.1 馬匹分段走位 (Runner Sections)
CREATE TABLE runner_sections (
    id SERIAL PRIMARY KEY,
    runner_id VARCHAR(50) REFERENCES runners(runner_id) ON DELETE CASCADE,
    stage_no INT NOT NULL,
    position_raw VARCHAR(20),
    distance_behind_raw VARCHAR(50),
    sectional_time VARCHAR(20),
    split_1 VARCHAR(20),
    split_2 VARCHAR(20),
    raw_json JSONB,
    UNIQUE(runner_id, stage_no)
);

-- ==========================================
-- 4. 派彩資料 (Payouts)
-- ==========================================
CREATE TABLE payouts (
    id SERIAL PRIMARY KEY,
    race_id VARCHAR(50) REFERENCES races(race_id) ON DELETE CASCADE,
    bet_type VARCHAR(50) NOT NULL,     -- 例如 '獨贏', '位置'
    combination VARCHAR(100) NOT NULL, -- 例如 '3,11'
    payout_amount NUMERIC NOT NULL,
    raw_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==========================================
-- 5. 站內衍生分析層 (Signals)
-- ==========================================

-- 5.1 人氣指標
CREATE TABLE popularity_metrics (
    race_id VARCHAR(50) PRIMARY KEY REFERENCES races(race_id) ON DELETE CASCADE,
    total_likes INT,
    famous_count INT,
    cache_hit BOOLEAN,
    raw_json JSONB
);

CREATE TABLE popularity_horse_tally (
    id SERIAL PRIMARY KEY,
    race_id VARCHAR(50) REFERENCES races(race_id) ON DELETE CASCADE,
    horse_no INT NOT NULL,
    like_count INT,
    ratio NUMERIC,
    UNIQUE(race_id, horse_no)
);

-- 5.2 推薦/趨勢
CREATE TABLE promote_signals (
    id SERIAL PRIMARY KEY,
    race_id VARCHAR(50) REFERENCES races(race_id) ON DELETE CASCADE,
    promote_type VARCHAR(50),
    scene_status INT,
    trend_raw JSONB,
    json_data_raw JSONB,
    source VARCHAR(50),
    raw_json JSONB
);

-- 5.3 折讓/盤口 (Discount4)
CREATE TABLE discount_signals (
    id SERIAL PRIMARY KEY,
    race_id VARCHAR(50) REFERENCES races(race_id) ON DELETE CASCADE,
    horse_no INT NOT NULL,
    win_code VARCHAR(20),
    win_value NUMERIC,
    pla_code VARCHAR(20),
    pla_value NUMERIC,
    add_code VARCHAR(20),
    add_value NUMERIC,
    win_odds_raw VARCHAR(20),
    pla_odds_raw VARCHAR(20),
    raw_json JSONB,
    UNIQUE(race_id, horse_no)
);

-- ==========================================
-- 6. AI 專用文字資料表 (Text Reports) - 滿足需求: 確保不遺漏 running_comment_text 及 incident_report_text
-- ==========================================
CREATE TABLE text_reports (
    id SERIAL PRIMARY KEY,
    entity_type VARCHAR(20) NOT NULL,    -- 'race' 或 'runner'
    entity_id VARCHAR(50) NOT NULL,      -- 對應 race_id 或 runner_id
    report_type VARCHAR(50) NOT NULL,    -- 'running_comment', 'incident_report', 'veterinary_record' 等
    report_text TEXT NOT NULL,           -- 原始文字
    report_text_clean TEXT,              -- 供 AI 或 NLP 處理後使用的清洗版
    source_api VARCHAR(100),             -- 資料來源端點或識別
    language VARCHAR(20) DEFAULT 'zh-HK',
    raw_json JSONB,                      -- 關聯的原始 JSON 段落
    nlp_result TEXT,                     -- LLM 結構化 JSON（has_excuse / stage / severity）
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==========================================
-- 7. 因子分數表 (Factor Scores) - 供未來的機器學習與排位預測查詢
-- ==========================================
CREATE TABLE factor_scores (
    id SERIAL PRIMARY KEY,
    factor_type VARCHAR(20) NOT NULL,    -- 'JOCKEY', 'TRAINER', 'SYNERGY', 'DRAW' 等
    bucket_id VARCHAR(50) NOT NULL,      -- 例如 'HV_C_1650'
    entity_name VARCHAR(100) NOT NULL,   -- 例如 '潘頓', '告東尼', '潘頓 & 告東尼'
    actual_runs INT NOT NULL,            -- 真實出賽次數
    weighted_runs NUMERIC NOT NULL,      -- 時間衰減加權後的出賽次數
    adjusted_score NUMERIC NOT NULL,     -- 貝葉斯平滑後的原始分數
    z_score NUMERIC NOT NULL,            -- 同分桶內的標準化分數 (Z-Score)
    calculated_at TIMESTAMPTZ DEFAULT NOW(),
    early_speed_z NUMERIC,               -- PACE：早段速度 Z（預計步速用）
    running_style VARCHAR(40),           -- PACE：跑法標籤
    UNIQUE(factor_type, bucket_id, entity_name)
);

-- 建立索引加速查詢
CREATE INDEX idx_text_reports_entity ON text_reports(entity_type, entity_id);
CREATE INDEX idx_text_reports_type ON text_reports(report_type);

-- 觸發器：自動更新 updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER trg_text_reports_updated_at
BEFORE UPDATE ON text_reports
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ==========================================
-- 8. 賽前排位與速勢走位 (Upcoming Races & Formguide)
-- ==========================================
CREATE TABLE upcoming_races (
    race_id VARCHAR(50) PRIMARY KEY,
    racing_date DATE,
    race_num INT,
    course VARCHAR(50),
    race_name VARCHAR(100),
    class VARCHAR(50),
    distance_m INT,
    track VARCHAR(50),
    ground VARCHAR(50),
    post_time TIMESTAMPTZ,          -- 開跑時間（HKJC post_time，含 +08:00）
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE upcoming_runners (
    runner_id VARCHAR(50) PRIMARY KEY,
    race_id VARCHAR(50) REFERENCES upcoming_races(race_id) ON DELETE CASCADE,
    horse_no INT,
    horse_name VARCHAR(100),
    horse_code VARCHAR(20),
    draw INT,
    jockey_name VARCHAR(50),
    trainer_name VARCHAR(50),
    handicap_weight NUMERIC,
    horse_weight NUMERIC,
    rating INT,
    rating_delta INT,
    gear VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE upcoming_formguide (
    runner_id VARCHAR(50) PRIMARY KEY,
    race_id VARCHAR(50),
    horse_no INT,
    form_text TEXT,
    raw_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE upcoming_form_ai (
    runner_id VARCHAR(50) PRIMARY KEY,
    race_id VARCHAR(50),
    horse_no INT,
    ai_score NUMERIC,
    confidence NUMERIC,
    summary TEXT,
    tags_json JSONB,
    risks_json JSONB,
    evidence_json JSONB,
    raw_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE upcoming_speedguide (
    runner_id VARCHAR(50) PRIMARY KEY,
    race_id VARCHAR(50),
    horse_no INT,
    form_rating VARCHAR(20),      -- Fitness：0=倒轉拇指(差), 1/2/3=向上拇指數
    speed_energy NUMERIC,         -- SpeedPRO Energy（速勢能量評估）
    speed_energy_delta NUMERIC,   -- Energy − Energy Required（官方主排序）
    raw_json JSONB,               -- 含 energyrequired、近績 energy 等
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 賽前預測快照（結算後比對 J18 名次，供因子命中率統計）
CREATE TABLE prediction_snapshot_batches (
    batch_id VARCHAR(64) PRIMARY KEY,
    racing_date DATE NOT NULL,
    course VARCHAR(10),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    settled_at TIMESTAMPTZ,
    note TEXT,
    provisional BOOLEAN DEFAULT FALSE,
    snapshot_kind VARCHAR(20) DEFAULT 'primary',
    revision_of VARCHAR(64)
);

CREATE TABLE prediction_snapshots (
    id SERIAL PRIMARY KEY,
    batch_id VARCHAR(64) NOT NULL REFERENCES prediction_snapshot_batches(batch_id) ON DELETE CASCADE,
    race_id VARCHAR(50) NOT NULL,
    horse_no INT NOT NULL,
    horse_name VARCHAR(100),
    jockey_name VARCHAR(50),
    trainer_name VARCHAR(50),
    draw INT,
    z_jockey NUMERIC,
    z_trainer NUMERIC,
    z_synergy NUMERIC,
    z_draw NUMERIC,
    z_horse NUMERIC,
    z_pace NUMERIC,
    z_speed NUMERIC,
    sg_contrib NUMERIC,
    total_score NUMERIC,
    model_win_prob NUMERIC,
    pred_rank INT,
    ai_score NUMERIC,
    confidence NUMERIC,
    ai_combo NUMERIC,
    fused_share NUMERIC,
    ad_pick_rank INT,
    settle_win_odds NUMERIC,
    model_coverage NUMERIC,
    coverage_json TEXT,
    provisional BOOLEAN DEFAULT FALSE,
    finish_order_num INT,
    UNIQUE (batch_id, race_id, horse_no)
);
CREATE INDEX idx_pred_snap_race ON prediction_snapshots(race_id);
CREATE INDEX idx_pred_snap_batch ON prediction_snapshots(batch_id);

-- 賽期表 + 賽日管線狀態（作戰室）
CREATE TABLE fixtures (
    racing_date DATE NOT NULL,
    course VARCHAR(10) NOT NULL,
    day_of_week VARCHAR(20),
    is_day_meeting BOOLEAN,
    session VARCHAR(20),
    status VARCHAR(40) DEFAULT 'PENDING',
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (racing_date, course)
);

CREATE TABLE meeting_pipeline (
    racing_date DATE NOT NULL,
    course VARCHAR(10) NOT NULL,
    stage VARCHAR(40) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    detail TEXT,
    manual_override BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (racing_date, course, stage)
);

-- 登入白名單（管理頁可編輯；Streamlit session 關卡）
CREATE TABLE auth_whitelist (
    id SERIAL PRIMARY KEY,
    token VARCHAR(255) NOT NULL,
    token_type VARCHAR(20) NOT NULL,
    role VARCHAR(20) NOT NULL,
    label TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);


-- 廣告包共用儲存（跨 CORN / Streamlit / Ad API；唔依賴本機碟）
CREATE TABLE IF NOT EXISTS ad_packages (
    id VARCHAR(64) PRIMARY KEY,
    racing_date DATE NOT NULL,
    course VARCHAR(8) NOT NULL,
    batch_id VARCHAR(64),
    status VARCHAR(32) NOT NULL,
    package_json JSONB NOT NULL,
    copy_json JSONB,
    social_json JSONB,
    poster_png BYTEA,
    webhook_json JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ad_packages_meeting ON ad_packages(racing_date, course);
CREATE INDEX IF NOT EXISTS idx_ad_packages_updated ON ad_packages(updated_at DESC);

CREATE TABLE IF NOT EXISTS ad_archives (
    racing_date DATE NOT NULL,
    course VARCHAR(8) NOT NULL,
    kind VARCHAR(32) NOT NULL,
    batch_id VARCHAR(64),
    payload_json JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (racing_date, course, kind)
);

ALTER TABLE prediction_snapshot_batches
    ADD COLUMN IF NOT EXISTS ad_status VARCHAR(20);

-- 常用查詢索引（既有資料庫由 meeting_tick 經 db_indexes.py 自動補上）
CREATE INDEX IF NOT EXISTS idx_payouts_race ON payouts(race_id, bet_type);
CREATE INDEX IF NOT EXISTS idx_upcoming_runners_race ON upcoming_runners(race_id);
CREATE INDEX IF NOT EXISTS idx_upcoming_formguide_race ON upcoming_formguide(race_id);
CREATE INDEX IF NOT EXISTS idx_upcoming_form_ai_race ON upcoming_form_ai(race_id);
CREATE INDEX IF NOT EXISTS idx_upcoming_speedguide_race ON upcoming_speedguide(race_id);
