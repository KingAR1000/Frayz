# frayz.lol

Static site for Frayz. No build step.

Preview locally:

```sh
python3 -m http.server 8788 --directory website
```

## Cloudflare Pages

Create a Pages project connected to this repository with:

- Production branch: `main`
- Framework preset: None
- Build command: (empty)
- Build output directory: `website`

Then add `frayz.lol` under the project's Custom domains. `_headers` sets the security and cache headers.
