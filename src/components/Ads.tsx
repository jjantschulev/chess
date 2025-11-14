import { useRef } from "react";
import { StyleSheet, View, Platform } from "react-native";
import type { WebView, WebViewNavigation } from "react-native-webview";
import { Linking } from "react-native";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";

const MAIN_ADS_ORIGINS = ["https://whop.com"];
const initialUrl = `${MAIN_ADS_ORIGINS[0]}/embedded/ads/v1/user_v9KUoZvTGp6ID/trading/?size=400x80`;

// Only import WebView and Linking on native platforms
const WebViewComponent =
  Platform.OS !== "web" ? require("react-native-webview").default : null;

export function Ads() {
  const webViewRef = Platform.OS !== "web" ? useRef<WebView>(null) : null;

  const handleNavigationStateChange = (navState: WebViewNavigation) => {
    if (navState.url !== initialUrl) {
      const url = new URL(navState.url);
      if (MAIN_ADS_ORIGINS.includes(url.origin)) {
        Linking.openURL(navState.url);
      }
      webViewRef?.current?.stopLoading();
      webViewRef?.current?.goBack();
    }
  };

  const handleShouldStartLoadWithRequest = (
    request: ShouldStartLoadRequest,
  ) => {
    if (request.url === initialUrl) {
      return true;
    }
    const url = new URL(request.url);
    if (MAIN_ADS_ORIGINS.includes(url.origin)) {
      Linking?.openURL(request.url);
    }
    return false;
  };

  // Render iframe for web
  if (!WebViewComponent) {
    return (
      <View style={styles.adContainer}>
        <iframe
          title="Whop Ads - trading"
          src={initialUrl}
          style={{
            height: 100,
            width: 400,
            border: "none",
            borderRadius: 10,
          }}
        />
      </View>
    );
  }

  // Render WebView for native platforms
  return (
    <View style={styles.adContainer}>
      <WebViewComponent
        ref={webViewRef}
        source={{
          uri: initialUrl,
        }}
        style={{
          height: 100,
          width: 400,
          borderRadius: 10,
        }}
        scrollEnabled={false}
        onNavigationStateChange={handleNavigationStateChange}
        onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  adContainer: {
    alignItems: "center",
    justifyContent: "center",
    height: 100,
    alignSelf: "stretch",
  },
});
