import axios from "axios";
import { storage } from "@/utils";
import { EnumStorageKey } from "@/enum";

const blobService = (axios as any).create({
    baseURL: import.meta.env.VITE_APP_INTERFACE_URL,
    timeout: 180 * 1000
});

blobService.interceptors.request.use(
    (config: any) => {
        const token = storage.get(EnumStorageKey["token"]);
        if (token) {
            config.headers.authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error: any) => Promise.reject(error)
);

function fetchAuthBlob(url: string): Promise<Blob> {
    return blobService
        .get(url, { responseType: "blob" })
        .then((res: any) => res.data as Blob);
}

export { fetchAuthBlob };
