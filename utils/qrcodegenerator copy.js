const QRCode = require('qrcode');
const { createCanvas, loadImage } = require('canvas');

async function create(dataForQRcode, center_image, width, cwidth) {
  const canvas = createCanvas(width, width);
  QRCode.toCanvas(
    canvas,
    dataForQRcode,
    {
      errorCorrectionLevel: "Q",
      margin: 1,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    }
  );

  // const ctx = canvas.getContext("2d");
  // const img = await loadImage(center_image);
  // const center = (width - cwidth) / 2;
  // ctx.drawImage(img, center, center, cwidth, cwidth);
  return canvas.toDataURL("image/png");
}

const QrCodeGenerator = async ({ val }) => {
  const fs = require('fs')
  const path = require('path')
  const centerImageBase64 = await fs.readFileSync(
    path.resolve('utils/archemlogo.png')
  );

  const qrCode = await create(
    val,
    centerImageBase64,
    150,
    48
  );


  // const base64Data = qrCode.replace(/^data:image\/png;base64,/, "");

  // // write the image file
  // await fs.writeFile(
  //   path.resolve(`./utils/testqrcode.png`),
  //   base64Data,
  //   "base64",
  //   function (err) {
  //     if (err) console.log(err);
  //   }
  // );

  return qrCode;
}

module.exports = { QrCodeGenerator }