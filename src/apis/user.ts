import http from "@/utils/http";

function getProtocolApi(): any {
    return http.get("/user/protocol", null);
}

function changeUserNameApi(params: any): any {
    return http.patch("/user/user-name", params);
}

function changePasswordApi(params: any): any {
    return http.patch("/user/password", params);
}

export { getProtocolApi, changeUserNameApi, changePasswordApi };
