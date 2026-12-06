import axios from "axios";

// API 根路径默认使用同源相对路径：
// - 开发环境：由 vite.config.js 的 /cgi-bin 代理转发到路由器
// - 生产环境：页面与 CGI 同源于 https://192.168.88.254:10443
// 若部署到非同源地址，可在 .env.local 中设置 VITE_API_BASE 覆盖（见 .env.example）。
const API_BASE = import.meta.env.VITE_API_BASE || "/cgi-bin/";

// 创建axios实例
const req = axios.create({
  baseURL: API_BASE,
  timeout: 9000
});

// 请求拦截器
req.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    const head_token = token ? `Bearer ${token}` : "";
    config.headers.Authorization = head_token;
    return config;
  },
  (err) => {
    return Promise.reject(err);
  }
);

// 响应拦截器
req.interceptors.response.use(
  (resp) => resp.data,
  (err) => {
    const errMap = {
      400: "客户端错误,请检查请求参数",
      401: "客户端错误,请检查登录状态",
      403: "拒绝访问,请检查登录权限",
      404: "资源未找到",
      500: "服务器端错误",
      502: "网关错误",
      503: "服务不可用",
      504: "网关超时",
    };

    let errMsg;

    if (err.response) {
      // 如果err.response存在，则获取状态码并查找对应的错误信息
      const resp_code = err.response.status;
      if (resp_code === 401){
        localStorage.setItem('token', '');
        window.location.reload();
      }
      errMsg = errMap[resp_code] || "接口返回了未知错误"; // 处理未映射的状态码
    } else {
      // 处理网络错误或其他异常
      errMsg = "获取返回码异常，请检查接口或网络";
    }

    // 返回拒绝的Promise，包含错误信息
    return Promise.reject(errMsg);
  }
);

export default req;
