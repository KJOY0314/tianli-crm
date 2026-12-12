INSERT INTO users (username,password_hash,name,role,active,must_change_password)
SELECT 'qa_cang',password_hash,'QA仓','仓库',true,false FROM users WHERE username='neiqin'
ON CONFLICT (username) DO NOTHING;
INSERT INTO users (username,password_hash,name,role,active,must_change_password)
SELECT 'qa_ywy',password_hash,'QA业务','业务员',true,false FROM users WHERE username='neiqin'
ON CONFLICT (username) DO NOTHING;
