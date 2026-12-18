const fs = require("node:fs");
const path = require("node:path");
const webpack = require("webpack");
const MinimizerPlugin = require("minimizer-webpack-plugin");

// Retain the notices with the deployed file, as in ICyWelds.
const packages = [
  "react",
  "react-dom",
  "scheduler",
  "three",
  "lucide-react",
  "@fontsource-variable/inter",
  "katex",
  "zod",
  "polygon-clipping",
  "robust-predicates",
  "splaytree",
  "jspdf",
  "@babel/runtime",
  "fflate",
  "fast-png",
  "iobuffer",
  "pako",
  "css-loader",
  "style-loader",
];
function notice(name) {
  const dir = path.join(__dirname, "node_modules", name);
  const filename =
    name === "splaytree"
      ? "Readme.md"
      : name === "polygon-clipping"
        ? "LICENSE.md"
        : "LICENSE";
  const text = fs.readFileSync(path.join(dir, filename), "utf8");
  return name + "\n" + text.split("## License").at(-1).trim();
}

module.exports = (env = {}) => {
  const site = path.resolve(__dirname, env.site || "../RetugSite/re-tug_site");
  if (
    !fs.existsSync(path.join(site, "manage.py")) ||
    !fs.existsSync(path.join(site, "blog/static"))
  ) {
    throw new Error(
      "Django site not found. Pass --env site=PATH to the directory containing manage.py.",
    );
  }

  return {
    mode: "production",
    entry: "./src/main.tsx",
    devtool: false,
    output: {
      path: path.join(site, "blog/static/blog/punch"),
      filename: "punch.js",
      publicPath: "",
    },
    resolve: {
      extensions: [".tsx", ".ts", ".js"],
      // Our jsPDF report uses vector commands only. Skip the optional HTML/SVG renderers.
      alias: { canvg: false, html2canvas: false, dompurify: false },
    },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          include: path.join(__dirname, "src"),
          loader: "esbuild-loader",
          options: { loader: "tsx", jsx: "automatic", target: "es2022" },
        },
        {
          test: /katex\.min\.css$/,
          enforce: "pre",
          loader: path.resolve(__dirname, "webpack.woff2.cjs"),
        },
        { test: /\.css$/, use: ["style-loader", "css-loader"] },
        { test: /\.woff2$/, type: "asset/inline" },
      ],
    },
    optimization: {
      minimizer: [new MinimizerPlugin({ extractComments: false })],
    },
    plugins: [
      // Keep the dynamically imported PDF module inside Django's fingerprinted asset.
      new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
      new webpack.BannerPlugin({
        banner: packages.map(notice).join("\n\n"),
        stage: webpack.Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE,
      }),
    ],
    performance: { maxAssetSize: 2500000, maxEntrypointSize: 2500000 },
  };
};
