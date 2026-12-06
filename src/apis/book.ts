import http from "@/utils/http";

function addBookApi(params: any): any {
    return http.post("/book/book", params);
}

function getBookApi(params: { id: number }): any {
    return http.get("/book/book", params);
}

function getAllBookApi(): any {
    return http.get("/book/all", null);
}

function listBookApi(): any {
    return http.get("/book/book/", null);
}

function pageBookApi(params: any): any {
    return http.get("/book/book/page", params);
}

function countBooksApi(): Promise<number> {
    return http.get("/book/book/statistics/count", null);
}

function getPdfApi(params: any): any {
    return http.get("/book/file/pdf", params);
}

function getSummaryApi(params: { bookId: number | null }): any {
    return http.get("/book/book/summary/" + params.bookId, null);
}

function getFileTypesApi(params: { bookId: number | null }): any {
    return http.get("/book/book/files/" + params.bookId, null);
}

function getTxtCharsetApi(params: { bookId: number }): any {
    return http.get("/book/file/txt/charset", params);
}

function generateBookIllustrationApi(params: { bookId: number; requestId: string; description: string }): any {
    return http.post(
        `/book/book/illustration/${params.bookId}?requestId=${encodeURIComponent(params.requestId)}&description=${encodeURIComponent(params.description)}`,
        null
    );
}

function getBookIllustrationsApi(params: { bookId: number }): any {
    return http.get(`/book/book/illustration/${params.bookId}`);
}

function getProgressApi(params: { bookId: number, mediaType: string }): any {
    return http.get("/book/progress/", params);
}

function updateProgressApi(params: { mediaId: number, progress: number, subProgress: number, mediaType: string }): any {
    return http.put("/book/progress/", params);
}

export {
    addBookApi,
    getBookApi,
    getAllBookApi,
    listBookApi,
    pageBookApi,
    countBooksApi,
    getSummaryApi,
    getFileTypesApi,
    generateBookIllustrationApi,
    getBookIllustrationsApi,
    getTxtCharsetApi,
    getProgressApi,
    updateProgressApi,
};
