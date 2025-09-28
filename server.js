const express = require('express');
const session = require('express-session');
const { Issuer, Strategy } = require('openid-client');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Session 配置
app.use(session({
    secret: 'your-secret-key-change-in-production',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false } // 在生产环境中应该设置为 true（需要 HTTPS）
}));

// 存储OIDC配置（在生产环境中应该使用数据库）
let oidcConfigs = new Map();

// 工具函数：解码JWT token
function decodeToken(token) {
    try {
        const decoded = jwt.decode(token, { complete: true });
        return decoded;
    } catch (error) {
        return null;
    }
}

// 工具函数：格式化时间戳
function formatTimestamp(timestamp) {
    if (!timestamp) return null;
    try {
        const date = new Date(timestamp * 1000);
        return {
            timestamp: timestamp,
            formatted: date.toISOString(),
            local: date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
        };
    } catch (error) {
        return { timestamp: timestamp, error: 'Invalid timestamp' };
    }
}

// 主页路由
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 配置OIDC提供商
app.post('/api/configure', async (req, res) => {
    const { issuerUrl, clientId, clientSecret, scopes } = req.body;
    
    if (!issuerUrl || !clientId || !clientSecret) {
        return res.status(400).json({
            success: false,
            error: '请提供所有必需的字段: Issuer URL, Client ID, Client Secret'
        });
    }

    try {
        // 发现OIDC配置
        const issuer = await Issuer.discover(issuerUrl);
        console.log('发现的 OIDC 配置:', issuer.metadata);

        const redirectUri = `http://localhost:${PORT}/auth/callback`;
        
        // 创建客户端
        const client = new issuer.Client({
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uris: [redirectUri],
            response_types: ['code']
        });

        // 生成配置ID
        const configId = uuidv4();
        
        // 存储配置
        oidcConfigs.set(configId, {
            issuer,
            client,
            scopes: scopes || 'openid profile email',
            redirectUri
        });

        // 在session中保存配置ID
        req.session.configId = configId;

        res.json({
            success: true,
            configId,
            issuerMetadata: issuer.metadata,
            redirectUri,
            message: 'OIDC 配置成功，可以开始授权流程'
        });

    } catch (error) {
        console.error('OIDC 配置错误:', error);
        res.status(400).json({
            success: false,
            error: `配置失败: ${error.message}`
        });
    }
});

// 开始授权流程
app.get('/auth/login', (req, res) => {
    const configId = req.session.configId;
    
    if (!configId || !oidcConfigs.has(configId)) {
        return res.status(400).json({
            success: false,
            error: '请先配置OIDC提供商'
        });
    }

    const config = oidcConfigs.get(configId);
    const { client, scopes } = config;

    // 生成state和nonce用于安全验证
    const state = uuidv4();
    const nonce = uuidv4();
    
    // 保存到session
    req.session.state = state;
    req.session.nonce = nonce;

    // 构建授权URL
    const authUrl = client.authorizationUrl({
        scope: scopes,
        state: state,
        nonce: nonce
    });

    console.log('重定向到授权URL:', authUrl);
    res.redirect(authUrl);
});

// 授权回调处理
app.get('/auth/callback', async (req, res) => {
    const configId = req.session.configId;
    
    if (!configId || !oidcConfigs.has(configId)) {
        return res.status(400).send('配置错误：找不到OIDC配置');
    }

    const config = oidcConfigs.get(configId);
    const { client } = config;

    try {
        // 验证state参数
        const { state, code, error } = req.query;
        
        if (error) {
            return res.status(400).send(`授权错误: ${error}`);
        }

        if (state !== req.session.state) {
            return res.status(400).send('State参数验证失败');
        }

        // 用授权码换取token
        const tokenSet = await client.callback(config.redirectUri, req.query, {
            state: req.session.state,
            nonce: req.session.nonce
        });

        console.log('获取到的tokens:', tokenSet);

        // 获取用户信息
        const userinfo = await client.userinfo(tokenSet);
        console.log('用户信息:', userinfo);

        // 解码tokens
        const idTokenDecoded = tokenSet.id_token ? decodeToken(tokenSet.id_token) : null;
        const accessTokenDecoded = tokenSet.access_token ? decodeToken(tokenSet.access_token) : null;

        // 将结果保存到session
        req.session.tokens = {
            access_token: tokenSet.access_token,
            id_token: tokenSet.id_token,
            refresh_token: tokenSet.refresh_token,
            token_type: tokenSet.token_type,
            expires_at: tokenSet.expires_at,
            scope: tokenSet.scope
        };

        req.session.userinfo = userinfo;
        req.session.decodedTokens = {
            id_token: idTokenDecoded,
            access_token: accessTokenDecoded
        };

        // 重定向到结果页面
        res.redirect('/tokens');

    } catch (error) {
        console.error('回调处理错误:', error);
        res.status(500).send(`回调处理失败: ${error.message}`);
    }
});

// 显示tokens页面
app.get('/tokens', (req, res) => {
    if (!req.session.tokens) {
        return res.redirect('/');
    }
    res.sendFile(path.join(__dirname, 'public', 'tokens.html'));
});

// API: 获取token数据
app.get('/api/tokens', (req, res) => {
    if (!req.session.tokens) {
        return res.status(401).json({
            success: false,
            error: '未找到tokens，请先进行授权'
        });
    }

    const tokens = req.session.tokens;
    const userinfo = req.session.userinfo;
    const decodedTokens = req.session.decodedTokens;

    // 处理过期时间
    const expiresAt = tokens.expires_at ? formatTimestamp(tokens.expires_at) : null;
    const now = Math.floor(Date.now() / 1000);
    const isExpired = tokens.expires_at && tokens.expires_at < now;

    res.json({
        success: true,
        tokens: {
            access_token: tokens.access_token,
            id_token: tokens.id_token,
            refresh_token: tokens.refresh_token,
            token_type: tokens.token_type,
            scope: tokens.scope,
            expires_at: expiresAt,
            is_expired: isExpired
        },
        userinfo,
        decoded: {
            id_token: decodedTokens.id_token,
            access_token: decodedTokens.access_token
        },
        timestamp: new Date().toISOString()
    });
});

// 清除session
app.post('/api/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({
                success: false,
                error: '登出失败'
            });
        }
        res.json({
            success: true,
            message: 'Session已清除'
        });
    });
});

// 健康检查端点
app.get('/api/health', (req, res) => {
    res.json({
        status: 'healthy',
        service: 'OIDC Client Tester',
        timestamp: new Date().toISOString()
    });
});

app.listen(PORT, () => {
    console.log(`OIDC Client Tester is running on http://localhost:${PORT}`);
    console.log('Open your browser and navigate to the URL above to configure and test OIDC!');
});