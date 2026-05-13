-- Migration: 0014_game_settings_seed
-- Write 3 gamification module switches. All disabled by default.

INSERT OR IGNORE INTO system_config (config_key, config_value, config_type, description) VALUES
    ('game_investment_tree_enabled', 'false', 'boolean', 'Enable investment tree visual display'),
    ('game_t_bird_enabled', 'false', 'boolean', 'Enable T-Bird T-reminder'),
    ('game_badges_enabled', 'false', 'boolean', 'Enable badge achievement system');
