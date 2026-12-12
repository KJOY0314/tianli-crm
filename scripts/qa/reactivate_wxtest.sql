UPDATE users SET active=true WHERE username='wxtest01';
SELECT username, role, active, must_change_password FROM users WHERE username='wxtest01';
