package com.intellectt.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * Each placement entity has its own HR / Contracts / Payroll / Accounts, and one entity's candidates must
 * not be visible to another entity — except a candidate whose payroll company is a different entity, which
 * that entity can also see (the same rule that copies both entities on the emails).
 */
class EntityIsolationApiTest extends ApiTestSupport {

    /** Creates an HR user bound to {@code entity} (null = none) and makes them ready to sign in. */
    private Account createHr(String sa, String entity) {
        String email = uniq("hr") + "@test.local";
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("fullName", "HR " + entity);
        body.put("email", email);
        body.put("password", PASSWORD);
        body.put("role", "HR");
        if (entity != null) {
            body.put("internalEntity", entity);
        }
        Res r = post("/api/users", sa, body);
        assertEquals(200, r.status(), () -> "create HR failed: " + r.body());
        assertEquals(entity, r.text("internalEntity"));
        jdbc.update("UPDATE users SET must_change_password = false WHERE id = ?", r.id());
        return new Account(r.id(), email, PASSWORD);
    }

    private boolean listsCandidate(String token, long id) {
        JsonNode content = get("/api/candidates?size=200", token).body().path("content");
        for (JsonNode n : content) {
            if (n.path("id").asLong() == id) {
                return true;
            }
        }
        return false;
    }

    @Test
    @DisplayName("HR only sees its own entity's candidates; another entity's HR is blocked from viewing and approving")
    void hrEntityIsolation() {
        String sa = admin();
        TeamSetup ts = newTeam(sa);
        String leadToken = login(ts.lead());

        // Candidate under 'novozen', advanced to HR / Contracts review.
        long id = submitCandidate(login(ts.recruiter())); // internalEntity defaults to novozen
        assertEquals(200, act(id, "sales-lead/approve", leadToken, null).status());

        Account hrNovozen = createHr(sa, "novozen");
        Account hrRevereit = createHr(sa, "revereit");

        String hrNovozenToken = login(hrNovozen);
        String hrRevereitToken = login(hrRevereit);

        // novozen HR sees it and can approve
        assertEquals(200, get("/api/candidates/" + id, hrNovozenToken).status());
        assertTrue(listsCandidate(hrNovozenToken, id));

        // revereit HR cannot see it, list it or approve it
        assertEquals(403, get("/api/candidates/" + id, hrRevereitToken).status());
        assertFalse(listsCandidate(hrRevereitToken, id));
        assertEquals(403, act(id, "hr/approve", hrRevereitToken, null).status());

        assertEquals(200, act(id, "hr/approve", hrNovozenToken, null).status());
    }

    @Test
    @DisplayName("When the payroll company is a different entity, that entity's HR can also see the candidate")
    void payrollEntitySeesWhenDifferent() {
        String sa = admin();
        TeamSetup ts = newTeam(sa);
        long id = submitCandidate(login(ts.recruiter()),
                Map.of("internalEntity", "novozen", "payrollCompany", "revereit"));
        assertEquals(200, act(id, "sales-lead/approve", login(ts.lead()), null).status());

        Account hrRevereit = createHr(sa, "revereit");

        // revereit is the payroll company (differs from placement novozen), so revereit HR sees it
        assertEquals(200, get("/api/candidates/" + id, login(hrRevereit)).status());
    }

    @Test
    @DisplayName("An HR with no entity assigned sees nothing")
    void noEntitySeesNothing() {
        String sa = admin();
        TeamSetup ts = newTeam(sa);
        long id = submitCandidate(login(ts.recruiter()));
        assertEquals(200, act(id, "sales-lead/approve", login(ts.lead()), null).status());

        Account hrNone = createHr(sa, null); // no entity assigned
        String token = login(hrNone);

        assertEquals(403, get("/api/candidates/" + id, token).status());
        assertFalse(listsCandidate(token, id));
    }
}
