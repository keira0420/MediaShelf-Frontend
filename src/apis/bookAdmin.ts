import http from "@/utils/http"

function updateConfig(params: any): any {
    return http.patch("/book/admin/config", params);
}

function listConfigApi(): any {
    return http.get("/book/admin/config", null);
}

function resetDatabaseApi(): any {
    return http.post("/book/admin/refresh-database", null);
}
function listBookTypeApi(): any {
    return http.get("/book/admin/design/book-type", null);
}
export {
    updateConfig,
    listConfigApi,
    resetDatabaseApi,
    listBookTypeApi,
}