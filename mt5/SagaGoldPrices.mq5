//+------------------------------------------------------------------+
//| SagaGoldPrices.mq5                                               |
//|                                                                  |
//| Posts gold's last 24 hours of 15-minute closes to the website    |
//| every 15 minutes, so HQ can draw a real chart on each article.   |
//|                                                                  |
//| It NEVER trades. It reads prices and sends what it read.         |
//| Attach it to any one spare chart. Setup: see mt5/README.md.      |
//+------------------------------------------------------------------+
#property version   "1.00"
#property description "Sends gold's 15-minute closes to the website for article charts. Never trades."

input string InpEndpoint = "https://sagaxventures.com/api/prices/ingest"; // Ingest URL
input string InpSecret   = "";        // RECORD_INGEST_SECRET (same value as on Vercel)
input string InpSymbol   = "XAUUSD";  // The broker's name for gold (XAUUSD, XAUUSD.m, GOLD...)

#define BARS_PER_POST 96   // 24 hours of M15; must not exceed MAX_BARS_PER_POST in src/lib/prices/gold.ts
#define EVERY_SECONDS 900  // 15 minutes

//+------------------------------------------------------------------+
int OnInit()
  {
   if(StringLen(InpSecret) < 32)
     {
      Print("SagaGold: InpSecret must be the 32+ character RECORD_INGEST_SECRET.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   if(!SymbolSelect(InpSymbol, true))
     {
      Print("SagaGold: the broker has no symbol named ", InpSymbol, ". Set InpSymbol to its name for gold.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   EventSetTimer(EVERY_SECONDS);
   Send();   // once now, then every 15 minutes
   return(INIT_SUCCEEDED);
  }

void OnDeinit(const int reason) { EventKillTimer(); }

void OnTimer()
  {
   if(!TerminalInfoInteger(TERMINAL_CONNECTED))
      return;
   Send();
  }

//+------------------------------------------------------------------+
void Send()
  {
   MqlRates rates[];
   ArraySetAsSeries(rates, false);
   int got = CopyRates(InpSymbol, PERIOD_M15, 1, BARS_PER_POST, rates);   // closed bars only
   if(got <= 0)
     {
      Print("SagaGold: no bars yet for ", InpSymbol, ", error ", GetLastError());
      return;
     }

   // Bar times are server time; the site wants UTC.
   // Rounded to the half hour: the two clocks are read a moment apart.
   long shift = (long)MathRound((double)(TimeTradeServer() - TimeGMT()) / 1800.0) * 1800;
   string body = "{\"symbol\":\"" + InpSymbol + "\",\"bars\":[";
   for(int i = 0; i < got; i++)
     {
      if(i > 0) body += ",";
      body += "{\"t\":" + IntegerToString((long)rates[i].time - shift) +
              ",\"c\":" + DoubleToString(rates[i].close, 2) + "}";
     }
   body += "]}";

   char data[];
   char result[];
   string responseHeaders;
   int n = StringToCharArray(body, data, 0, WHOLE_ARRAY, CP_UTF8);
   ArrayResize(data, n - 1);
   string headers = "Content-Type: application/json\r\n" +
                    "Authorization: Bearer " + InpSecret + "\r\n";
   ResetLastError();
   int status = WebRequest("POST", InpEndpoint, headers, 15000, data, result, responseHeaders);
   if(status == -1)
     {
      int err = GetLastError();
      if(err == 4014)
         Print("SagaGold: add the site to Tools > Options > Expert Advisors > 'Allow WebRequest for listed URL'.");
      else
         Print("SagaGold: WebRequest failed, error ", err);
      return;
     }
   if(status != 200)
      PrintFormat("SagaGold: the site refused the prices, HTTP %d: %s", status, CharArrayToString(result, 0, WHOLE_ARRAY, CP_UTF8));
  }
//+------------------------------------------------------------------+
