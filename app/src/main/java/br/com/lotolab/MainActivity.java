package br.com.lotolab;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * LotoLab 4: a página em assets/www rodando num WebView, sem servidor.
 *
 * Os arquivos são servidos por interceptação em https://loto.local/ — uma
 * "origem" de verdade, então o localStorage funciona como num site. É a MESMA
 * origem do app antigo (v2/v3): instalado por cima, o app novo enxerga os
 * jogos que estavam salvos no aparelho e os traz para "Meus jogos".
 *
 * As chamadas à API da CAIXA também passam por aqui e são feitas em código
 * nativo: não dependem de CORS nem do WebView aceitar a resposta.
 */
public class MainActivity extends Activity {

    private static final String HOST = "loto.local";
    private static final String BASE = "https://" + HOST + "/";
    private static final String CAIXA = "servicebus2.caixa.gov.br";
    private WebView web;

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("js", "application/javascript");
        MIME.put("css", "text/css");
        MIME.put("json", "application/json");
        MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png");
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        int fundo = getColor(R.color.bg);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // localStorage: jogos salvos e concursos novos ficam no aparelho
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setTextZoom(100);                    // o app já se ajusta; fonte gigante do sistema quebraria as tabelas
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setBackgroundColor(fundo);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith(BASE)) {
                    String path = request.getUrl().getPath();
                    if (path == null || path.equals("/")) path = "/index.html";
                    return dosAssets("www" + path);
                }
                if (CAIXA.equals(request.getUrl().getHost())) {
                    return daCaixa(url, request.getRequestHeaders().get("User-Agent"));
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (u.toString().startsWith(BASE)) return false;
                // link para fora (site da CAIXA etc.) abre no navegador do celular
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* sem navegador */ }
                return true;
            }
        });

        // Respeita as barras do sistema: o conteúdo não fica embaixo do relógio nem dos botões.
        FrameLayout raiz = new FrameLayout(this);
        raiz.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        raiz.setBackgroundColor(fundo);
        raiz.setFitsSystemWindows(true);
        setContentView(raiz);

        if (Build.VERSION.SDK_INT >= 33) {
            // Android 13+: o "voltar" passa primeiro pela página (fecha o painel, volta para Resultado)
            OnBackInvokedCallback cb = this::voltar;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb);
        }
        web.loadUrl(BASE + "index.html");
    }

    /** Busca na CAIXA em código nativo e devolve para a página com CORS liberado. */
    private WebResourceResponse daCaixa(String url, String agente) {
        HttpURLConnection conn = null;
        Map<String, String> cab = new HashMap<>();
        cab.put("Access-Control-Allow-Origin", "*");
        cab.put("Cache-Control", "no-store");
        try {
            conn = (HttpURLConnection) URI.create(url).toURL().openConnection();
            conn.setRequestProperty("Accept", "application/json");
            // mesma identificação do navegador do WebView: a proteção anti-robô da CAIXA aceita
            conn.setRequestProperty("User-Agent", agente != null && !agente.isEmpty() ? agente : "LotoLab-Android/4");
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(12000);
            int codigo = conn.getResponseCode();
            InputStream in = codigo >= 400 ? conn.getErrorStream() : conn.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] pedaco = new byte[8192];
            int r;
            while (in != null && (r = in.read(pedaco)) != -1) buf.write(pedaco, 0, r);
            String motivo = conn.getResponseMessage();
            return new WebResourceResponse("application/json", "UTF-8", codigo,
                    motivo == null || motivo.isEmpty() ? "OK" : motivo, cab, new ByteArrayInputStream(buf.toByteArray()));
        } catch (Exception e) {
            // sem internet: resposta curta para o app seguir com o histórico que já tem
            return new WebResourceResponse("application/json", "UTF-8", 503, "Offline", cab,
                    new ByteArrayInputStream("{\"erro\":\"sem conexao\"}".getBytes(StandardCharsets.UTF_8)));
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private WebResourceResponse dosAssets(String caminho) {
        try {
            InputStream in = getAssets().open(caminho);
            Map<String, String> cab = new HashMap<>();
            cab.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mimeDe(caminho), "UTF-8", 200, "OK", cab, in);
        } catch (IOException e) {
            return null;   // 404 natural
        }
    }

    private String mimeDe(String caminho) {
        int ponto = caminho.lastIndexOf('.');
        String ext = ponto >= 0 ? caminho.substring(ponto + 1).toLowerCase() : "";
        String m = MIME.get(ext);
        return m != null ? m : "application/octet-stream";
    }

    private void voltar() {
        web.evaluateJavascript("(window.voltar&&voltar())?1:0", v -> {
            if (!"1".equals(v)) finish();
        });
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        voltar();   // Android 12 para trás
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }
}
