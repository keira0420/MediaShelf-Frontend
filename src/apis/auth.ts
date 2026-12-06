import http from "@/utils/http";

function registerApi(params: any): any {
    return http.post("/auth/auth/register", params);
}

function loginApi(params: any): any {
    console.log(params);
    return http.post("/auth/auth/login", params);
}

export {registerApi, loginApi};
