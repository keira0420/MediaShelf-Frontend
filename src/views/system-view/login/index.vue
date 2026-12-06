<template>
    <div class="auth-page" :class="{ 'auth-page--dark': theme.darkMode }">
        <div class="auth-bg" />
        <div class="auth-orbs auth-orbs--tl" />
        <div class="auth-orbs auth-orbs--br" />

        <button class="auth-theme-toggle mc-icon-btn" type="button" title="切换主题" @click="toggleDark">
            <Icon :icon="theme.darkMode ? 'material-symbols:light-mode-rounded' : 'material-symbols:dark-mode-rounded'" :width="18" :height="18" />
        </button>

        <section class="auth-shell mc-glass">
            <div class="auth-brand">
                <div class="auth-brand-mark">
                    <Icon icon="material-symbols:movie-outline-rounded" :width="28" :height="28" />
                </div>
                <div class="auth-brand-title">
                    <span class="auth-brand-media">拾藏</span> MediaShelf
                </div>
                <div class="auth-brand-sub">私人媒体中心 · 一处安放你的光影与记忆</div>
            </div>

            <n-form id="form" ref="formRef" :model="formValue" :rules="rules" :show-label="false" class="auth-form">
                <n-form-item label="用户名" path="userName">
                    <n-input
                        v-model:value="formValue.userName"
                        placeholder="邮箱 / 手机号 / 账号"
                        clearable
                        @keyup.enter="PostLogin"
                    >
                        <template #prefix>
                            <Icon icon="material-symbols:person-rounded" :width="16" :height="16" />
                        </template>
                    </n-input>
                </n-form-item>

                <n-form-item label="密码" path="password">
                    <n-input
                        v-model:value="formValue.password"
                        placeholder="密码"
                        type="password"
                        show-password-on="click"
                        @keyup.enter="PostLogin"
                    >
                        <template #prefix>
                            <Icon icon="material-symbols:lock-rounded" :width="16" :height="16" />
                        </template>
                    </n-input>
                </n-form-item>

                <div class="auth-row">
                    <n-checkbox v-model:checked="needSave">记住我</n-checkbox>
                </div>

                <n-button
                    type="primary"
                    attr-type="button"
                    class="auth-submit"
                    size="large"
                    block
                    :loading="submitting"
                    @click="PostLogin"
                >
                    <Icon icon="material-symbols:login-rounded" :width="18" :height="18" />
                    登录
                </n-button>
            </n-form>

            <div class="auth-footer">
                还没有账号？
                <button class="auth-link" type="button" @click="routerPush({ name: 'register' })">点我注册</button>
            </div>
        </section>
    </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, Ref, ref } from "vue";
import { Router } from "vue-router";
import { Icon } from "@iconify/vue";
import { useRouterPush } from "@/composables";
import { storage } from "@/utils";
import { loginApi } from "@/apis/auth";
import { useThemeStore } from "@/store";
import { UserLoginResponse } from "@/interface";
import { EnumStorageKey } from "@/enum";

const { routerPush } = useRouterPush();
const theme = useThemeStore();

function toggleDark(): void {
    theme.setDarkMode(!theme.darkMode);
}

const formValue: Ref<{ userName: string; password: string }> = ref({ userName: "", password: "" });
declare const window: Window & { $message: any; $router: Router };

const rules: object = {
    userName: {
        required: true,
        validator(_rule: any, value: string) {
            if (!value) {
                return new Error("请输入邮箱或手机号。");
            }
            if (!/^(\w+@(\w+\.)+\w+)|([0-9]{11})|\w+$/.test(value)) {
                return new Error("请输入正确的邮箱或手机号。");
            }
            return true;
        },
        trigger: "blur"
    },
    password: {
        required: true,
        message: "请输入密码。",
        trigger: ["input", "blur"]
    }
};

const GetCookie = (): void => {
    if (document.cookie.length > 0) {
        const cookie: string[] = document.cookie.split("; ");
        cookie.forEach(function (element): void {
            const result: string[] = element.split("=");
            if (result[0] === "userName") {
                formValue.value.userName = result[1];
            } else if (result[0] === "password") {
                formValue.value.password = result[1];
            }
        });
    }
};

onMounted(() => {
    storage.remove(EnumStorageKey["token"]);
    GetCookie();
});

const formRef: Ref = ref(null);
const needSave: Ref<boolean> = ref(true);
const submitting = ref(false);

const SetCookie = (userName: string, password: string, exdays: number): void => {
    const exdate: Date = new Date();
    exdate.setTime(exdate.getTime() + 24 * 60 * 60 * 1000 * exdays);
    window.document.cookie = `userName` + `=${userName};path=/;expires=${exdate.toUTCString()}`;
    window.document.cookie = `password` + `=${password};path=/;expires=${exdate.toUTCString()}`;
};

const PostLogin = (): void => {
    SetCookie("", "", -1);
    formRef.value.validate((errors: boolean) => {
        if (!errors) {
            submitting.value = true;
            loginApi({ userName: formValue.value.userName, password: formValue.value.password })
                .then((response: UserLoginResponse) => {
                    window.$message.success("登录成功");
                    const token: string = response;
                    storage.set(EnumStorageKey["token"], token);
                    if (needSave.value) {
                        SetCookie(formValue.value.userName, formValue.value.password, 7);
                    }
                    routerPush({ name: "home" });
                })
                .catch((_error: {}) => {
                    submitting.value = false;
                })
                .finally(() => {
                    submitting.value = false;
                });
        } else {
            window.$message.error("请正确输入信息");
        }
    });
};

defineExpose({ formRef, formValue, rules, needSave, PostLogin });
</script>

<style scoped>
.auth-page {
    position: relative;
    isolation: isolate;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    width: 100%;
    padding: 24px;
    box-sizing: border-box;
    overflow: hidden;
    color: var(--mc-text);
    background: var(--mc-page-bg);
}

.auth-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    background: var(--mc-shell-bg);
    backdrop-filter: blur(14px);
}

.auth-bg::after {
    content: "";
    position: absolute;
    inset: 0;
    background:
        radial-gradient(circle at 18% 22%, var(--mc-card-bg), transparent 45%),
        linear-gradient(180deg, rgba(6, 10, 20, 0.08), rgba(6, 10, 20, 0.18));
}

.auth-orbs {
    position: absolute;
    z-index: 0;
    border-radius: 50%;
    filter: blur(80px);
    pointer-events: none;
    opacity: 0.55;
    transition: opacity 0.4s ease;
}

.auth-orbs--tl {
    top: -160px;
    left: -120px;
    width: 480px;
    height: 480px;
    background: radial-gradient(circle at 30% 30%, rgba(56, 189, 248, 0.55), transparent 70%);
}

.auth-orbs--br {
    bottom: -180px;
    right: -140px;
    width: 540px;
    height: 540px;
    background: radial-gradient(circle at 70% 70%, rgba(168, 85, 247, 0.5), transparent 70%);
}

.auth-page--dark .auth-orbs {
    opacity: 0.4;
}

.auth-theme-toggle {
    position: absolute;
    top: 22px;
    right: 24px;
    z-index: 12;
    width: 40px;
    height: 40px;
    border-radius: 12px;
}

.auth-shell {
    position: relative;
    z-index: 2;
    width: min(420px, 100%);
    padding: 32px 32px 26px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 22px;
    animation: auth-fade-in 0.4s ease both;
}

@keyframes auth-fade-in {
    from {
        opacity: 0;
        transform: translateY(12px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

/* 品牌区 */
.auth-brand {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    text-align: center;
}

.auth-brand-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 58px;
    height: 58px;
    border-radius: 18px;
    color: #ffffff;
    background: linear-gradient(135deg, var(--mc-accent), rgba(99, 102, 241, 0.85));
    box-shadow: 0 14px 34px -10px var(--mc-accent), inset 0 1px 0 rgba(255, 255, 255, 0.35);
}

.auth-brand-title {
    font-size: 26px;
    font-weight: 800;
    letter-spacing: 0.5px;
    color: var(--mc-text);
}

.auth-brand-media {
    background: linear-gradient(120deg, var(--mc-accent), rgba(168, 85, 247, 0.9));
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
}

.auth-brand-sub {
    font-size: 12px;
    color: var(--mc-text-secondary);
}

/* 表单 */
.auth-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.auth-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: -2px;
}

.auth-submit {
    margin-top: 6px;
    height: 44px;
    border-radius: 12px;
    font-weight: 700;
    letter-spacing: 1px;
    gap: 6px;
}

.auth-footer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-size: 13px;
    color: var(--mc-text-secondary);
}

.auth-link {
    border: none;
    background: transparent;
    color: var(--mc-accent);
    font-weight: 600;
    cursor: pointer;
    padding: 0;
    transition: color 0.2s ease, text-decoration-color 0.2s ease;
    text-decoration: underline;
    text-decoration-color: transparent;
    text-underline-offset: 3px;
}

.auth-link:hover {
    color: var(--mc-accent-hover);
    text-decoration-color: var(--mc-accent-hover);
}

@media (max-width: 480px) {
    .auth-shell {
        padding: 24px 22px;
    }

    .auth-brand-title {
        font-size: 22px;
    }
}
</style>

<style>
.auth-page .n-input {
    --n-border-radius: 12px !important;
    --n-color: var(--mc-card-bg) !important;
    --n-color-focus: var(--mc-card-bg-hover) !important;
    --n-text-color: var(--mc-text) !important;
    --n-placeholder-color: var(--mc-text-muted) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-hover: 1px solid var(--mc-border-active) !important;
    --n-border-focus: 1px solid var(--mc-border-active) !important;
    --n-box-shadow-focus: 0 0 0 3px var(--mc-accent-soft) !important;
    --n-caret-color: var(--mc-accent) !important;
}

.auth-page .n-input .n-input__input-el,
.auth-page .n-input .n-input__textarea-el {
    color: var(--mc-text);
}

.auth-page .n-input .n-input__prefix {
    color: var(--mc-text-muted);
}

.auth-page .n-input--focus .n-input__prefix {
    color: var(--mc-accent);
}

.auth-page .n-checkbox {
    --n-color: var(--mc-card-bg) !important;
    --n-color-checked: var(--mc-accent) !important;
    --n-border: 1px solid var(--mc-border) !important;
    --n-border-checked: 1px solid var(--mc-accent) !important;
    --n-text-color: var(--mc-text-secondary) !important;
}

.auth-page .n-button--primary-type {
    --n-color: var(--mc-accent) !important;
    --n-color-hover: var(--mc-accent-hover) !important;
    --n-color-pressed: var(--mc-accent) !important;
    --n-border: 1px solid var(--mc-accent) !important;
    --n-border-hover: 1px solid var(--mc-accent-hover) !important;
    --n-text-color: #ffffff !important;
    --n-text-color-hover: #ffffff !important;
    box-shadow: 0 12px 28px -10px var(--mc-accent);
    transition: background 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.auth-page .n-button--primary-type:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 18px 36px -12px var(--mc-accent);
}

.auth-page .n-button--primary-type:active:not(:disabled) {
    transform: translateY(0) scale(0.985);
}
</style>
