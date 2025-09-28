# OIDC Client Tester

一个用于测试OIDC (OpenID Connect) 提供商的本地客户端工具，可以进行完整的授权流程并获取实际的tokens。

## 功能特性

- � **完整OIDC流程**: 实现标准的Authorization Code Flow
- ⚙️ **动态配置**: 支持配置任意OIDC提供商（Issuer URL, Client ID, Client Secret）
- 🎫 **Token获取**: 获取Access Token, ID Token和Refresh Token
- � **用户信息**: 自动获取并显示用户详细信息
- 🔍 **Token解析**: 自动解码并展示JWT token的完整内容
- 🎨 **友好界面**: 清晰的Web界面展示完整的授权流程和结果
- 🔒 **本地运行**: 所有数据处理都在本地进行，保证安全性

## 快速开始

### 1. 安装依赖
```bash
npm install
```

### 2. 启动服务
```bash
npm start
```

或者使用开发模式（支持热重载）：
```bash
npm run dev
```

### 3. 访问应用
打开浏览器访问: http://localhost:3000

## 使用步骤

### 1. 配置OIDC提供商
在首页填写以下信息：
- **Issuer URL**: OIDC提供商的发现端点URL
- **Client ID**: 在OIDC提供商注册获得的客户端ID  
- **Client Secret**: 在OIDC提供商注册获得的客户端密钥
- **Scopes**: 请求的权限范围（默认: `openid profile email`）

### 2. 设置回调URL
在你的OIDC提供商中配置回调URL：
```
http://localhost:3000/auth/callback
```

### 3. 开始授权流程
1. 点击"配置并测试连接"按钮
2. 系统会自动发现OIDC配置
3. 点击"开始OIDC授权登录"
4. 跳转到OIDC提供商进行登录
5. 授权后自动跳转回本地查看tokens

## API端点

### POST /api/configure
配置OIDC提供商

**请求体:**
```json
{
  "issuerUrl": "https://your-oidc-provider.com",
  "clientId": "your-client-id", 
  "clientSecret": "your-client-secret",
  "scopes": "openid profile email"
}
```

### GET /auth/login
开始OIDC授权流程，跳转到提供商登录页面

### GET /auth/callback
OIDC授权回调处理端点

### GET /tokens
显示获取到的tokens页面

### GET /api/tokens
获取当前session中的token数据

**响应:**
```json
{
  "success": true,
  "tokens": {
    "access_token": "eyJ...",
    "id_token": "eyJ...", 
    "refresh_token": "eyJ...",
    "token_type": "Bearer",
    "scope": "openid profile email",
    "expires_at": { ... },
    "is_expired": false
  },
  "userinfo": {
    "sub": "user-id",
    "name": "User Name",
    "email": "user@example.com",
    ...
  },
  "decoded": {
    "id_token": { "header": {...}, "payload": {...} },
    "access_token": { "header": {...}, "payload": {...} }
  }
}
```

### POST /api/logout
清除当前session

## 支持的OIDC提供商

理论上支持所有符合OpenID Connect标准的提供商，例如：

- **Auth0**: `https://your-domain.auth0.com`
- **Okta**: `https://your-domain.okta.com`
- **Azure AD**: `https://login.microsoftonline.com/{tenant}/v2.0`
- **Google**: `https://accounts.google.com`
- **Keycloak**: `https://your-keycloak.com/auth/realms/{realm}`
- **自建OIDC服务**: 任何实现了OpenID Connect的服务

## 安全说明

- 🔒 Client Secret仅在服务器端使用，不会暴露给前端
- 🛡️ 使用state和nonce参数防止CSRF和重放攻击
- 💾 Tokens仅存储在本地session中，重启服务后自动清除
- 🌐 仅适用于开发和测试环境，生产环境需要HTTPS

## 项目结构
```
├── server.js              # 主服务器文件 (Express + OIDC逻辑)
├── public/
│   ├── index.html         # 配置页面
│   └── tokens.html        # Token展示页面
├── package.json           # 项目配置和依赖
└── README.md             # 说明文档
```

## 环境变量
- `PORT`: 服务器端口（默认: 3000）

## 常见问题

### 1. 回调URL不匹配
确保在OIDC提供商中配置的回调URL为: `http://localhost:3000/auth/callback`

### 2. Client Secret错误  
检查Client ID和Client Secret是否正确，确保客户端类型为"Confidential"

### 3. Scope权限不足
根据OIDC提供商支持的scope调整权限请求

### 4. 发现端点错误
确保Issuer URL正确，通常应该能够访问 `{issuer}/.well-known/openid_configuration`

## License

ISC