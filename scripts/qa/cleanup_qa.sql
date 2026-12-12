UPDATE users SET active=false WHERE username IN ('qa_cang','qa_ywy','qa_neiqin','qa_v','wxtest01');
SELECT username, active FROM users WHERE username LIKE 'qa_%' OR username='wxtest01';
