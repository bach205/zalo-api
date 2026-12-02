import { CookieJar, type SerializedCookie, type SerializedCookieJar } from "tough-cookie";

import { writeFile } from "node:fs/promises";
import type { ContextBase } from "../context.js";
import { ZaloApiError } from "../Errors/ZaloApiError.js";
import { logger, request } from "../utils.js";

export enum LoginQRCallbackEventType {
    QRCodeGenerated,
    QRCodeExpired,
    QRCodeScanned,
    QRCodeDeclined,
    GotLoginInfo,
}

export type LoginQRCallbackEvent =
    | {
          type: LoginQRCallbackEventType.QRCodeGenerated;
          data: {
              code: string;
              image: string;
              options: {
                  enabledCheckOCR: boolean;
                  enabledMultiLayer: boolean;
              };
              token?: string;
          };
          actions: {
              saveToFile: (qrPath?: string) => Promise<unknown>;
              retry: () => unknown;
              abort: () => unknown;
          };
      }
    | {
          type: LoginQRCallbackEventType.QRCodeExpired;
          data: null;
          actions: {
              retry: () => unknown;
              abort: () => unknown;
          };
      }
    | {
          type: LoginQRCallbackEventType.QRCodeScanned;
          data: {
              avatar: string;
              display_name: string;
          };
          actions: {
              retry: () => unknown;
              abort: () => unknown;
          };
      }
    | {
          type: LoginQRCallbackEventType.QRCodeDeclined;
          data: {
              code: string;
          };
          actions: {
              retry: () => unknown;
              abort: () => unknown;
          };
      }
    | {
          type: LoginQRCallbackEventType.GotLoginInfo;
          data: {
              cookie: SerializedCookie[];
              imei: string;
              userAgent: string;
          };
          actions: null;
      };

export type LoginQRCallback = (event: LoginQRCallbackEvent) => unknown;

async function loadLoginPage(ctx: ContextBase) {
    const response = await request(ctx, "https://id.zalo.me/account?continue=https%3A%2F%2Fchat.zalo.me%2F", {
        headers: {
            accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
            "accept-language": "vi-VN,vi;q=0.9,fr-FR;q=0.8,fr;q=0.7,en-US;q=0.6,en;q=0.5",
            "cache-control": "max-age=0",
            priority: "u=0, i",
            "sec-ch-ua": '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "sec-fetch-dest": "document",
            "sec-fetch-mode": "navigate",
            "sec-fetch-site": "same-site",
            "sec-fetch-user": "?1",
            "upgrade-insecure-requests": "1",
            Referer: "https://chat.zalo.me/",
            "Referrer-Policy": "strict-origin-when-cross-origin",
        },
        method: "GET",
    });

    const html = await response.text();

    const regex = /https:\/\/stc-zlogin\.zdn\.vn\/main-([\d.]+)\.js/;
    const match = html.match(regex);

    return match?.[1];
}

async function getLoginInfo(ctx: ContextBase, version: string) {
    const form = new URLSearchParams();
    form.append("continue", "https://chat.zalo.me/");
    form.append("v", version);

    return await request(ctx, "https://id.zalo.me/account/logininfo", {
        headers: {
            accept: "*/*",
            "accept-language": "vi-VN,vi;q=0.9,fr-FR;q=0.8,fr;q=0.7,en-US;q=0.6,en;q=0.5",
            "content-type": "application/x-www-form-urlencoded",
            priority: "u=1, i",
            "sec-ch-ua": '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-origin",
            Referer: "https://id.zalo.me/account?continue=https%3A%2F%2Fchat.zalo.me%2F",
            "Referrer-Policy": "strict-origin-when-cross-origin",
        },
        body: form,
        method: "POST",
    })
        .then((res) => res.json())
        .catch(logger(ctx).error);
}

async function generate(
    ctx: ContextBase,
    version: string,
): Promise<{
    data: {
        code: string;
        image: string;
        options: {
            enabledCheckOCR: boolean;
            enabledMultiLayer: boolean;
        };
        token?: string;
    } | null;
    error_code: number;
    error_message: string;
}> {
    const form = new URLSearchParams();
    // 1 = client tu ve QR (luong thiet bi tin cay cua Zalo Web), 0 = dung anh QR may chu tra
    form.append("cliGenQR", "0");
    form.append("continue", "https://chat.zalo.me/");
    form.append("v", version);

    return await request(ctx, "https://id.zalo.me/account/authen/qr/generate", {
        headers: {
            accept: "*/*",
            "accept-language": "vi-VN,vi;q=0.9,fr-FR;q=0.8,fr;q=0.7,en-US;q=0.6,en;q=0.5",
            "content-type": "application/x-www-form-urlencoded",
            priority: "u=1, i",
            "sec-ch-ua": '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-origin",
            Referer: "https://id.zalo.me/account?continue=https%3A%2F%2Fchat.zalo.me%2F",
            "Referrer-Policy": "strict-origin-when-cross-origin",
        },
        body: form,
        method: "POST",
    })
        .then((res) => res.json())
        .catch(logger(ctx).error);
}

async function saveQRCodeToFile(filepath: string, imageData: string) {
    await writeFile(filepath, imageData, "base64");
}

async function waitingScan(
    ctx: ContextBase,
    version: string,
    code: string,
    signal: AbortSignal,
): Promise<
    | {
          data: {
              avatar: string;
              display_name: string;
              // 4: can quet lan hai (kem ma QR moi), 5: that bai
              status?: number;
              code?: string;
              token?: string;
              image?: string;
          } | null;
          error_code: number;
          error_message: string;
      }
    | undefined
> {
    const form = new URLSearchParams();
    form.append("code", code);
    form.append("continue", "https://chat.zalo.me/");
    form.append("v", version);

    return await request(ctx, "https://id.zalo.me/account/authen/qr/waiting-scan", {
        headers: {
            accept: "*/*",
            "accept-language": "vi-VN,vi;q=0.9,fr-FR;q=0.8,fr;q=0.7,en-US;q=0.6,en;q=0.5",
            "content-type": "application/x-www-form-urlencoded",
            priority: "u=1, i",
            "sec-ch-ua": '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-origin",
            Referer: "https://id.zalo.me/account?continue=https%3A%2F%2Fchat.zalo.me%2F",
            "Referrer-Policy": "strict-origin-when-cross-origin",
        },
        body: form,
        method: "POST",
        signal,
    })
        .then((res) => (res.status == 502 || res.status == 504 ? { error_code: 8 } : res.json()))
        .then((data) => {
            if (data.error_code == 8) {
                return waitingScan(ctx, version, code, signal);
            }

            return data;
        })
        .catch((e) => {
            if (!signal.aborted) logger(ctx).error(e);
        });
}

async function waitingConfirm(
    ctx: ContextBase,
    version: string,
    code: string,
    signal: AbortSignal,
): Promise<
    | {
          data: { url?: string } | null;
          error_code: number;
          error_message: string;
      }
    | undefined
> {
    const form = new URLSearchParams();
    form.append("code", code);
    form.append("continue", "https://chat.zalo.me/");
    form.append("v", version);

    logger(ctx).info("Please confirm on your phone");

    return await request(ctx, "https://id.zalo.me/account/authen/qr/waiting-confirm", {
        headers: {
            accept: "*/*",
            "accept-language": "vi-VN,vi;q=0.9,fr-FR;q=0.8,fr;q=0.7,en-US;q=0.6,en;q=0.5",
            "content-type": "application/x-www-form-urlencoded",
            priority: "u=1, i",
            "sec-ch-ua": '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-origin",
            Referer: "https://id.zalo.me/account?continue=https%3A%2F%2Fchat.zalo.me%2F",
            "Referrer-Policy": "strict-origin-when-cross-origin",
        },
        body: form,
        method: "POST",
        signal,
    })
        .then((res) => (res.status == 502 || res.status == 504 ? { error_code: 8 } : res.json()))
        .then((data) => {
            if (data.error_code == 8) {
                return waitingConfirm(ctx, version, code, signal);
            }

            return data;
        })
        .catch((e) => {
            if (!signal.aborted) logger(ctx).error(e);
        });
}

async function checkSession(ctx: ContextBase, url?: string) {
    return await request(
        ctx,
        url ?? "https://id.zalo.me/account/checksession?continue=https%3A%2F%2Fchat.zalo.me%2Findex.html",
        {
            headers: {
                accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
                "accept-language": "vi-VN,vi;q=0.9,fr-FR;q=0.8,fr;q=0.7,en-US;q=0.6,en;q=0.5",
                priority: "u=0, i",
                "sec-ch-ua": '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
                "sec-ch-ua-mobile": "?0",
                "sec-ch-ua-platform": '"Windows"',
                "sec-fetch-dest": "document",
                "sec-fetch-mode": "navigate",
                "sec-fetch-site": "same-origin",
                "upgrade-insecure-requests": "1",
                Referer: "https://id.zalo.me/account?continue=https%3A%2F%2Fchat.zalo.me%2F",
                "Referrer-Policy": "strict-origin-when-cross-origin",
            },
            redirect: "manual",
            method: "GET",
        },
    ).catch(logger(ctx).error);
}

async function getUserInfo(ctx: ContextBase): Promise<
    | {
          data: {
              logged: boolean;
              session_chat_valid: boolean;
              info: {
                  name: string;
                  avatar: string;
              };
          } | null;
          error_code: number;
          error_message: string;
      }
    | undefined
> {
    return await request(ctx, "https://jr.chat.zalo.me/jr/userinfo", {
        headers: {
            accept: "*/*",
            "accept-language": "vi-VN,vi;q=0.9,fr-FR;q=0.8,fr;q=0.7,en-US;q=0.6,en;q=0.5",
            priority: "u=1, i",
            "sec-ch-ua": '"Chromium";v="130", "Google Chrome";v="130", "Not?A_Brand";v="99"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-site",
            Referer: "https://chat.zalo.me/",
            "Referrer-Policy": "strict-origin-when-cross-origin",
        },
        method: "GET",
    })
        .then((res) => res.json())
        .catch(logger(ctx).error);
}

export async function loginQR(
    ctx: ContextBase,
    options: { userAgent: string; qrPath?: string },
    callback?: LoginQRCallback,
) {
    ctx.cookie = new CookieJar();
    ctx.userAgent = options.userAgent;

    return new Promise<{
        userInfo: {
            name: string;
            avatar: string;
        };
        cookies: SerializedCookieJar["cookies"];
        // @TODO
        // eslint-disable-next-line
    } | null>(async (resolve, reject) => {
        // Khai bao truoc moi callback: abort() co the duoc goi ngay trong callback QRCodeGenerated
        const controller = new AbortController();
        let qrTimeout: ReturnType<typeof setTimeout> | null = null;

        function clearQrTimeout() {
            if (qrTimeout) {
                clearTimeout(qrTimeout);
                qrTimeout = null;
            }
        }

        try {
            function retry() {
                controller.abort();
                clearQrTimeout();
                return resolve(loginQR(ctx, options, callback));
            }

            function abort() {
                controller.abort();
                clearQrTimeout();
            }

            if (ctx.options.logging) console.log();

            const loginVersion = await loadLoginPage(ctx);
            if (!loginVersion) return reject(new ZaloApiError("Cannot get API login version"));

            logger(ctx).info("Got login version:", loginVersion);

            await getLoginInfo(ctx, loginVersion);
            const qrGenResult = await generate(ctx, loginVersion);
            if (!qrGenResult || !qrGenResult.data)
                return reject(
                    new ZaloApiError(`Unable to generate QRCode\nResponse: ${JSON.stringify(qrGenResult, null, 2)}`),
                );

            let qrData = qrGenResult.data;

            function handleQrTimeout() {
                abort();

                logger(ctx).info("QR expired!");

                if (callback) {
                    callback({
                        type: LoginQRCallbackEventType.QRCodeExpired,
                        data: null,
                        actions: {
                            retry,
                            abort() {
                                resolve(null);
                            },
                        },
                    });
                } else {
                    resolve(loginQR(ctx, options));
                }
            }

            let scanResult: Awaited<ReturnType<typeof waitingScan>>;

            // Zalo co the yeu cau quet lan hai: tra ma QR moi (status 4) -> hien ma moi va cho quet tiep
            while (true) {
                const currentQr = qrData;

                if (callback) {
                    callback({
                        type: LoginQRCallbackEventType.QRCodeGenerated,
                        data: {
                            ...currentQr,
                            image: currentQr.image.replace(/^data:image\/png;base64,/, ""),
                        },
                        actions: {
                            async saveToFile(qrPath = options.qrPath ?? "qr.png") {
                                await saveQRCodeToFile(qrPath, currentQr.image.replace(/^data:image\/png;base64,/, ""));
                                logger(ctx).info("Scan the QR code at", `'${qrPath}'`, "to proceed with login");
                            },
                            retry,
                            abort,
                        },
                    });
                } else {
                    const qrPath = options.qrPath ?? "qr.png";

                    await saveQRCodeToFile(qrPath, currentQr.image.replace(/^data:image\/png;base64,/, ""));
                    logger(ctx).info("Scan the QR code at", `'${qrPath}'`, "to proceed with login");
                }

                if (controller.signal.aborted) return resolve(null);

                clearQrTimeout();
                qrTimeout = setTimeout(handleQrTimeout, 100_000);

                scanResult = await waitingScan(ctx, loginVersion, currentQr.code, controller.signal);
                if (!scanResult || !scanResult.data) return resolve(null);
                if (scanResult.data.status == 5)
                    return reject(
                        new ZaloApiError(`QRCode login failed.\nResponse: ${JSON.stringify(scanResult, null, 2)}`),
                    );
                if (scanResult.data.status != 4) break;

                const { code, token, image } = scanResult.data;
                if (!code || !token || !image)
                    return reject(
                        new ZaloApiError(
                            `A second scan is required but no QR code was returned.\nResponse: ${JSON.stringify(scanResult, null, 2)}`,
                        ),
                    );

                logger(ctx).info("A second scan is required");
                qrData = { ...qrData, code, token, image };
            }

            if (callback) {
                callback({
                    type: LoginQRCallbackEventType.QRCodeScanned,
                    data: scanResult.data,
                    actions: {
                        retry,
                        abort,
                    },
                });
            }

            // Da quet: het han 100 giay khong cat ngang buoc xac nhan nua
            clearQrTimeout();
            if (controller.signal.aborted) return resolve(null);

            const confirmResult = await waitingConfirm(ctx, loginVersion, qrData.code, controller.signal);
            if (!confirmResult) return resolve(null);

            if (confirmResult.error_code == -13) {
                if (callback) {
                    callback({
                        type: LoginQRCallbackEventType.QRCodeDeclined,
                        data: {
                            code: qrData.code,
                        },
                        actions: {
                            retry,
                            abort() {
                                resolve(null);
                            },
                        },
                    });
                } else {
                    logger(ctx).error("QRCode login declined");
                    resolve(null);
                }

                return;
            } else if (confirmResult.error_code == -14) {
                // Ma het han o phia Zalo truoc khi xac nhan
                return handleQrTimeout();
            } else if (confirmResult.error_code != 0) {
                return reject(
                    new ZaloApiError(`An error has occurred.\nResponse: ${JSON.stringify(confirmResult, null, 2)}`),
                );
            }

            const checkSessionResult = await checkSession(ctx, confirmResult.data?.url);
            if (!checkSessionResult) return resolve(null);

            logger(ctx).info("Successfully logged into the account", scanResult.data.display_name);

            const userInfo = await getUserInfo(ctx);
            if (!userInfo || !userInfo.data) return reject(new ZaloApiError("Can't get account info"));
            if (!userInfo.data.logged) return reject(new ZaloApiError("Can't login"));

            resolve({
                cookies: ctx.cookie!.toJSON()!.cookies,
                userInfo: userInfo.data.info,
            });
        } catch (error) {
            controller.abort();
            clearQrTimeout();
            reject(error);
        }
    });
}
