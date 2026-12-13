const jwebtoken = require('jsonwebtoken');

// use 'utf8' to get string instead of byte array  (512 bit key)
var privateKEY = `-----BEGIN RSA PRIVATE KEY-----
MIIEoQIBAAKCAQB6sQwO/WPkTg4IZDwnW3AmSprt6e6occ5V/40WhJK9fAoOwfl7
/xQf0L5dLKd7WPazE8NZiu9VAXcaXpYfu1WgA5/PTiAgQlDSpVnuWInIKezEb90v
mIrpn/0jQqTNyoFsVwJSLQYMPwMWO8Hzl0RvMDcrHMANqA2R5OEQd720voWlliST
1HhzyN1fq0rUxrYzGo3yazUlCIq6yfPssJ/yMGuWKrrN4DBgeU4swyIX29e/Q6s4
Ygz/zZjnYq51R4R7cjKa0m0qVqaqbbYhTu1kFGKxASVPfIomeV13iINPR+3fRUFy
mXXpUMusI51q58nUm87j0Q/k2HUpFxFkvz2RAgMBAAECggEAEceAQNfVVus8u1iT
IvzsJpBfHSTuMbi0NuAeeOnjPdQwvOy9E4vmRaoBPA1Rg91jepXdlCc/AWmB8e9M
//IsuVBtIyRmIWaawbu2aYSpCrmQlvLC8bfAQZSuoSJyMWQsFyAQtQnTO4kSEHG+
bGc6QoaRKA01g4Ub2k15k+JWOk/AMWEId1iGq2iL+09+Y5Sef8ZiGHsqPAm98OR2
YroTMtosc6wh7Kxtynh1RRGI6DYPglSkhaLivkzu8xIhYbQYagwbKOL7GbiITyHs
zVjA67pHh743YldnHPvQljzhkPqUjnH2yTWfB2Zt0MkX9fGIS3xuwdR0QOaNE9jd
H+lKRQKBgQDq6Y9vAwJYkIZhJ7ugwrp0Y5anBS2bqMF9IsYCB0wyBMlVJ+VxzFG0
DtXVlE02K0z0X3wmVGOnyHVMq5cmLS5igKx0YYKEy1kDm/usIbHA7alvDVKECkNq
kiT0MtKFyj6wxf1t7ub8FJgG9k3VIL47Jm9sGlMdhFWvuA9aTPl8dwKBgQCFtJSO
JV/3Sz/p9bFZtohOTrkktpgSNyLn5HOPzGsyhL/62+lSlKUyaJknas15lYS7vQrp
q86C8YmzgF5gM+U2aIXTOQMHpd4f7NM+ZLXikENYuSw9risKRhsPh+Y4O701amdb
vqpo4AfnsXh+svr/hGYsOKb/k2imzxSuhuaANwKBgEQdYyzCR5zck0p6leogbKYw
9k8JrlbTUP9y5M1TxmE+iA58GgisQQifwJtEfDr3xUGaqkoG8DqHYpPPsW0tbqS7
QMYiPBE7UV09jnUz8/HIN/fuef21aCTvqW1xix+mLBVf44NL4Yg4hHiIVLs22lIW
a/qBi5YkeCASk8kQRsszAoGAEOR3wF3Ieh3vvUdlWMhPAFXB3nmTTPnaVyHt18Uj
5gYPm0odeGl/VZcRgoFj5HCXjICd2Ff0h2as1xjo04667tzVy5HwaA70uWPabI+c
yzsexx7eEAzpMysYUCYDWCd0CEOhO14jeYyUcxlg9+D1BUNdBUlDEBc3qZuQKVyx
0pECgYBWH/v+eOy7RRBFuZ2BRhjlPjG4zlGVJT0JjRC5XGw+nGboXgbCh9S/wscY
ZOjt8nRjo4x1Lr/nh4Z2j0++1ddNkmM1GgDI8bAIMUVldlf6FTYP6dW8nG1meeTj
cn1yDG2gnK923dVwBNZ/P9c9a8S59oQl9KJ6Pl/M1Qd+OyvjVg==
-----END RSA PRIVATE KEY-----`;
var publicKEY = `-----BEGIN PUBLIC KEY-----
MIIBITANBgkqhkiG9w0BAQEFAAOCAQ4AMIIBCQKCAQB6sQwO/WPkTg4IZDwnW3Am
Sprt6e6occ5V/40WhJK9fAoOwfl7/xQf0L5dLKd7WPazE8NZiu9VAXcaXpYfu1Wg
A5/PTiAgQlDSpVnuWInIKezEb90vmIrpn/0jQqTNyoFsVwJSLQYMPwMWO8Hzl0Rv
MDcrHMANqA2R5OEQd720voWlliST1HhzyN1fq0rUxrYzGo3yazUlCIq6yfPssJ/y
MGuWKrrN4DBgeU4swyIX29e/Q6s4Ygz/zZjnYq51R4R7cjKa0m0qVqaqbbYhTu1k
FGKxASVPfIomeV13iINPR+3fRUFymXXpUMusI51q58nUm87j0Q/k2HUpFxFkvz2R
AgMBAAE=
-----END PUBLIC KEY-----`;

module.exports = {
        encode: (payload) => {
                /*
                sOptions = {
                issuer: "Authorizaxtion/Resource/This server",
                subject: "iam@user.me", 
                audience: "Client_Identity" // this should be provided by client
                }
                */
                // Token signing options
                var signOptions = {
                        issuer: 'CEVALogististics',
                        subject: 'buildportal',
                        audience: 'https://archemicalscorp.com',
                        expiresIn: '12h',
                        algorithm: "RS256"
                };
                return jwebtoken.sign(payload, privateKEY, signOptions);
        },
        decode: (token) => {
                /*
                vOption = {
                issuer: "Authorization/Resource/This server",
                subject: "iam@user.me", 
                audience: "Client_Identity" // this should be provided by client
                }  
                */
                var verifyOptions = {
                        issuer: 'CEVALogististics',
                        subject: 'buildportal',
                        audience: 'https://archemicalscorp.com',
                        // expiresIn:  "12h",
                        expiresIn: "12h",
                        algorithm: ["RS256"]
                };
                try {
                        let payload = jwebtoken.verify(token, publicKEY, verifyOptions);
                        return { valid: true, payload: payload };
                } catch (err) {
                        if (err.name === 'TokenExpiredError') {
                                return { valid: false, expired: true };
                        } else {
                                return { valid: false, expired: false, errormessage: err.message };
                        }
                }
        },
        forcedecode: (token) => {
                return jwebtoken.decode(token, { complete: true });
                //returns null if token is invalid
        }
}